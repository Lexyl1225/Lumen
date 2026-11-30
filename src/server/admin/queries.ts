import "server-only";
import { and, asc, count, desc, eq, gte, ilike, isNotNull, or, sql } from "drizzle-orm";
import { db } from "@/db/client";
import {
  aiUsage,
  auditLog,
  book,
  chapterProgress,
  chatMessage,
  chatThread,
  explanationCache,
  plan,
  planDay,
  planEnrollment,
  promptVersion,
  translation,
  user,
  userProfile,
  verse,
} from "@/db/schema";
import { DEFAULT_TIMEZONE, localDate } from "@/lib/dates";
import type { ChapterMap } from "@/lib/reference-parser";
import { aiConfig, aiEnabled } from "../ai/client";
import { getActivePrompt } from "../ai/prompt";
import { getAiLimits } from "../settings";

export async function getOverview() {
  const dayAgo = new Date(Date.now() - 86_400_000);
  const today = localDate(new Date(), DEFAULT_TIMEZONE);
  const [[readers], [suspended], [completedToday], usage, [enrollments], [threads]] = await Promise.all([
    db.select({ n: count() }).from(userProfile),
    db.select({ n: count() }).from(userProfile).where(isNotNull(userProfile.suspendedAt)),
    db
      .select({ n: count() })
      .from(chapterProgress)
      .where(sql`(${chapterProgress.completedAt} at time zone ${DEFAULT_TIMEZONE})::date = ${today}::date`),
    db
      .select({ status: aiUsage.status, n: count(), tokens: sql<number>`coalesce(sum(${aiUsage.tokensIn} + ${aiUsage.tokensOut}), 0)::int` })
      .from(aiUsage)
      .where(gte(aiUsage.createdAt, dayAgo))
      .groupBy(aiUsage.status),
    db.select({ n: count() }).from(planEnrollment).where(eq(planEnrollment.active, true)),
    db.select({ n: count() }).from(chatThread).where(or(eq(chatThread.flagged, true), isNotNull(chatThread.reportedAt))),
  ]);
  const byStatus = Object.fromEntries(usage.map((u) => [u.status, u]));
  const requests = usage.filter((u) => u.status !== "rate_limited").reduce((s, u) => s + u.n, 0);
  const errors = byStatus.error?.n ?? 0;
  const tokens = usage.reduce((s, u) => s + u.tokens, 0);
  return {
    readers: readers.n,
    suspended: suspended.n,
    chaptersCompletedToday: completedToday.n,
    aiRequests24h: requests,
    aiCached24h: byStatus.cached?.n ?? 0,
    aiRateLimited24h: byStatus.rate_limited?.n ?? 0,
    /** One spend unit = 1,000 tokens (prompt + completion). */
    aiSpendUnits24h: Math.round(tokens / 100) / 10,
    errorRate24h: requests ? errors / requests : 0,
    activeEnrollments: enrollments.n,
    flaggedThreads: threads.n,
    aiEnabled: aiEnabled(),
  };
}

export async function searchUsers(q: string, limit = 50) {
  const term = q.trim();
  const where = term ? or(ilike(user.email, `%${term}%`), ilike(user.name, `%${term}%`)) : undefined;
  return db
    .select({
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt,
      role: userProfile.role,
      suspendedAt: userProfile.suspendedAt,
    })
    .from(user)
    .innerJoin(userProfile, eq(userProfile.userId, user.id))
    .where(where)
    .orderBy(desc(user.createdAt))
    .limit(limit);
}

export async function getTranslationsAdmin() {
  const [rows, counts] = await Promise.all([
    db.select().from(translation).orderBy(asc(translation.slug)),
    db
      .select({
        translationId: verse.translationId,
        verses: count(),
        embedded: sql<number>`count(${verse.embedding})::int`,
      })
      .from(verse)
      .groupBy(verse.translationId),
  ]);
  const books = await db
    .select({ translationId: book.translationId, books: count(), dc: sql<number>`count(*) filter (where ${book.testament} = 'DC')::int` })
    .from(book)
    .groupBy(book.translationId);
  return rows.map((t) => ({
    ...t,
    verses: counts.find((c) => c.translationId === t.slug)?.verses ?? 0,
    embedded: counts.find((c) => c.translationId === t.slug)?.embedded ?? 0,
    books: books.find((b) => b.translationId === t.slug)?.books ?? 0,
    deuteroBooks: books.find((b) => b.translationId === t.slug)?.dc ?? 0,
  }));
}

/** Largest chapter map across translations, for validating plan text that may name any imported book. */
export async function getUnionChapterMap(): Promise<ChapterMap> {
  const rows = await db.select({ osis: book.osis, verseCounts: book.verseCounts }).from(book);
  const map: ChapterMap = {};
  for (const r of rows) {
    const prev = map[r.osis];
    if (!prev || r.verseCounts.length > prev.length) map[r.osis] = r.verseCounts;
  }
  return map;
}

export async function getPlansAdmin() {
  return db
    .select({
      id: plan.id,
      slug: plan.slug,
      name: plan.name,
      kind: plan.kind,
      dayCount: plan.dayCount,
      published: plan.published,
      updatedAt: plan.updatedAt,
      enrolled: sql<number>`(select count(*)::int from ${planEnrollment} where ${planEnrollment.planId} = ${plan.id} and ${planEnrollment.active})`,
    })
    .from(plan)
    .orderBy(asc(plan.id));
}

export async function getPlanForEdit(id: number) {
  const [p] = await db.select().from(plan).where(eq(plan.id, id));
  if (!p) return null;
  const days = await db
    .select({ dayIndex: planDay.dayIndex, osis: planDay.osis, chapterStart: planDay.chapterStart, chapterEnd: planDay.chapterEnd })
    .from(planDay)
    .where(eq(planDay.planId, id))
    .orderBy(asc(planDay.dayIndex), asc(planDay.id));
  return { plan: p, days };
}

export async function getBotSettings() {
  const [active, versions, limits, [cache]] = await Promise.all([
    getActivePrompt(),
    db
      .select({
        version: promptVersion.version,
        model: promptVersion.model,
        temperature: promptVersion.temperature,
        note: promptVersion.note,
        createdAt: promptVersion.createdAt,
        createdBy: user.email,
      })
      .from(promptVersion)
      .leftJoin(user, eq(user.id, promptVersion.createdBy))
      .orderBy(desc(promptVersion.version))
      .limit(20),
    getAiLimits(),
    db.select({ n: count(), hits: sql<number>`coalesce(sum(${explanationCache.hits}), 0)::int` }).from(explanationCache),
  ]);
  const cfg = aiConfig();
  return {
    active,
    versions,
    limits,
    cacheEntries: cache.n,
    cacheHits: cache.hits,
    env: { chatModel: cfg.chatModel, embedModel: cfg.embedModel, baseURL: cfg.baseURL, enabled: aiEnabled() },
  };
}

export async function getFlaggedThreads() {
  return db
    .select({
      id: chatThread.id,
      title: chatThread.title,
      flagReason: chatThread.flagReason,
      reportedAt: chatThread.reportedAt,
      hiddenAt: chatThread.hiddenAt,
      flagged: chatThread.flagged,
      updatedAt: chatThread.updatedAt,
      email: user.email,
      messages: sql<number>`(select count(*)::int from ${chatMessage} where ${chatMessage.threadId} = ${chatThread.id})`,
    })
    .from(chatThread)
    .innerJoin(user, eq(user.id, chatThread.userId))
    .where(or(eq(chatThread.flagged, true), isNotNull(chatThread.reportedAt), isNotNull(chatThread.hiddenAt)))
    .orderBy(desc(chatThread.updatedAt))
    .limit(100);
}

export async function getThreadMessagesAdmin(threadId: string) {
  return db
    .select({ id: chatMessage.id, role: chatMessage.role, content: chatMessage.content, flagged: chatMessage.flagged, createdAt: chatMessage.createdAt })
    .from(chatMessage)
    .where(and(eq(chatMessage.threadId, threadId)))
    .orderBy(asc(chatMessage.createdAt));
}

export async function getAuditLog(page: number, pageSize = 50) {
  return db
    .select()
    .from(auditLog)
    .orderBy(desc(auditLog.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
}
