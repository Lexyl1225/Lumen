import "server-only";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db/client";
import {
  bookmark,
  chapterProgress,
  chatThread,
  highlight,
  note,
  plan,
  planDay,
  planEnrollment,
  readingPosition,
  readingSession,
  translation,
  verse,
} from "@/db/schema";
import { computeStreak, localDate, planDayFor, startOfWeek } from "@/lib/dates";
import type { SessionUser } from "../auth";
import { getBooks } from "../bible/queries";

export async function getChapterUserData(userId: string, timezone: string, translationId: string, osis: string, chapter: number) {
  const inChapter = and(eq(verse.translationId, translationId), eq(verse.osis, osis), eq(verse.chapter, chapter));
  const [highlights, bookmarks, notes, reads] = await Promise.all([
    db
      .select({ number: verse.number, color: highlight.color })
      .from(highlight)
      .innerJoin(verse, eq(verse.id, highlight.verseId))
      .where(and(eq(highlight.userId, userId), inChapter)),
    db
      .select({ number: verse.number })
      .from(bookmark)
      .innerJoin(verse, eq(verse.id, bookmark.verseId))
      .where(and(eq(bookmark.userId, userId), inChapter)),
    db
      .select()
      .from(note)
      .where(
        and(eq(note.userId, userId), eq(note.translationId, translationId), eq(note.osis, osis), eq(note.chapter, chapter)),
      )
      .orderBy(asc(note.verseStart), asc(note.createdAt)),
    db
      .select({ completedAt: chapterProgress.completedAt })
      .from(chapterProgress)
      .where(
        and(
          eq(chapterProgress.userId, userId),
          eq(chapterProgress.translationId, translationId),
          eq(chapterProgress.osis, osis),
          eq(chapterProgress.chapter, chapter),
        ),
      )
      .orderBy(desc(chapterProgress.completedAt))
      .limit(1),
  ]);
  const lastReadAt = reads[0]?.completedAt ?? null;
  const today = localDate(new Date(), timezone);
  return {
    highlights: Object.fromEntries(highlights.map((h) => [h.number, h.color])) as Record<number, string>,
    bookmarks: bookmarks.map((b) => b.number),
    notes,
    lastReadAt,
    readToday: lastReadAt ? localDate(lastReadAt, timezone) === today : false,
  };
}

export async function getReadingPosition(userId: string) {
  const [row] = await db
    .select({
      translationId: readingPosition.translationId,
      shortName: translation.shortName,
      osis: readingPosition.osis,
      chapter: readingPosition.chapter,
      verse: readingPosition.verse,
      scroll: readingPosition.scroll,
      updatedAt: readingPosition.updatedAt,
    })
    .from(readingPosition)
    .innerJoin(translation, eq(translation.slug, readingPosition.translationId))
    .where(eq(readingPosition.userId, userId));
  return row ?? null;
}

export interface PlanAssignment {
  enrollmentId: number;
  planId: number;
  planName: string;
  dayCount: number;
  startedOn: string;
  day: number;
  finished: boolean;
  readings: Array<{ osis: string; chapterStart: number; chapterEnd: number; done: boolean }>;
  completedDays: number;
}

/** Today's assignment for the active plan. Missed days stay missed; "today" follows the calendar. */
export async function getActivePlanToday(user: Pick<SessionUser, "id" | "timezone">): Promise<PlanAssignment | null> {
  const [enrollment] = await db
    .select({
      id: planEnrollment.id,
      planId: planEnrollment.planId,
      startedOn: planEnrollment.startedOn,
      name: plan.name,
      dayCount: plan.dayCount,
    })
    .from(planEnrollment)
    .innerJoin(plan, eq(plan.id, planEnrollment.planId))
    .where(and(eq(planEnrollment.userId, user.id), eq(planEnrollment.active, true)));
  if (!enrollment) return null;

  const today = localDate(new Date(), user.timezone);
  const day = planDayFor(enrollment.startedOn, today);
  const finished = day > enrollment.dayCount;

  // Chapters read (any translation) on or after the plan's start date.
  const readSince = await db
    .selectDistinct({ osis: chapterProgress.osis, chapter: chapterProgress.chapter })
    .from(chapterProgress)
    .where(
      and(
        eq(chapterProgress.userId, user.id),
        sql`(${chapterProgress.completedAt} at time zone ${user.timezone})::date >= ${enrollment.startedOn}::date`,
      ),
    );
  const readSet = new Set(readSince.map((r) => `${r.osis}:${r.chapter}`));
  const isDone = (osis: string, from: number, to: number) => {
    for (let c = from; c <= to; c++) if (!readSet.has(`${osis}:${c}`)) return false;
    return true;
  };

  const days = await db
    .select({ dayIndex: planDay.dayIndex, osis: planDay.osis, chapterStart: planDay.chapterStart, chapterEnd: planDay.chapterEnd })
    .from(planDay)
    .where(eq(planDay.planId, enrollment.planId))
    .orderBy(asc(planDay.dayIndex), asc(planDay.id));

  const byDay = new Map<number, typeof days>();
  for (const d of days) byDay.set(d.dayIndex, [...(byDay.get(d.dayIndex) ?? []), d]);
  let completedDays = 0;
  for (const rows of byDay.values()) if (rows.every((r) => isDone(r.osis, r.chapterStart, r.chapterEnd))) completedDays++;

  const readings = finished
    ? []
    : (byDay.get(day) ?? []).map((r) => ({ ...r, done: isDone(r.osis, r.chapterStart, r.chapterEnd) }));

  return {
    enrollmentId: enrollment.id,
    planId: enrollment.planId,
    planName: enrollment.name,
    dayCount: enrollment.dayCount,
    startedOn: enrollment.startedOn,
    day,
    finished,
    readings,
    completedDays,
  };
}

export async function getPublishedPlans() {
  return db
    .select({ id: plan.id, name: plan.name, description: plan.description, dayCount: plan.dayCount, kind: plan.kind })
    .from(plan)
    .where(eq(plan.published, true))
    .orderBy(asc(plan.id));
}

export async function getUserNotes(userId: string) {
  return db.select().from(note).where(eq(note.userId, userId)).orderBy(desc(note.updatedAt)).limit(200);
}

export async function getUserThreads(userId: string) {
  return db
    .select({
      id: chatThread.id,
      title: chatThread.title,
      updatedAt: chatThread.updatedAt,
      reportedAt: chatThread.reportedAt,
      messages: sql<number>`(select count(*)::int from chat_message m where m.thread_id = ${chatThread.id})`,
    })
    .from(chatThread)
    .where(and(eq(chatThread.userId, userId), isNull(chatThread.hiddenAt)))
    .orderBy(desc(chatThread.updatedAt))
    .limit(100);
}

export async function getDashboard(user: SessionUser) {
  const position = await getReadingPosition(user.id);
  const activeTranslation = position?.translationId ?? "kjv";
  const today = localDate(new Date(), user.timezone);
  const weekStart = startOfWeek(today);

  const [dateRows, perBook, minutesRow, assignment, recentHighlights, recentNotes, recentBookmarks, recentThreads, books] =
    await Promise.all([
      db
        .selectDistinct({ day: sql<string>`to_char((${chapterProgress.completedAt} at time zone ${user.timezone})::date, 'YYYY-MM-DD')` })
        .from(chapterProgress)
        .where(eq(chapterProgress.userId, user.id)),
      db
        .select({ osis: chapterProgress.osis, read: sql<number>`count(distinct ${chapterProgress.chapter})::int` })
        .from(chapterProgress)
        .where(and(eq(chapterProgress.userId, user.id), eq(chapterProgress.translationId, activeTranslation)))
        .groupBy(chapterProgress.osis),
      db
        .select({ seconds: sql<number>`coalesce(sum(${readingSession.visibleSeconds}), 0)::int` })
        .from(readingSession)
        .where(
          and(
            eq(readingSession.userId, user.id),
            sql`(${readingSession.startedAt} at time zone ${user.timezone})::date >= ${weekStart}::date`,
          ),
        ),
      getActivePlanToday(user),
      db
        .select({
          id: highlight.id,
          color: highlight.color,
          verseId: highlight.verseId,
          text: verse.text,
          translationId: verse.translationId,
          osis: verse.osis,
          chapter: verse.chapter,
          number: verse.number,
          updatedAt: highlight.updatedAt,
        })
        .from(highlight)
        .innerJoin(verse, eq(verse.id, highlight.verseId))
        .where(eq(highlight.userId, user.id))
        .orderBy(desc(highlight.updatedAt))
        .limit(5),
      db.select().from(note).where(eq(note.userId, user.id)).orderBy(desc(note.updatedAt)).limit(5),
      db
        .select({
          id: bookmark.id,
          label: bookmark.label,
          translationId: verse.translationId,
          osis: verse.osis,
          chapter: verse.chapter,
          number: verse.number,
          text: verse.text,
          createdAt: bookmark.createdAt,
        })
        .from(bookmark)
        .innerJoin(verse, eq(verse.id, bookmark.verseId))
        .where(eq(bookmark.userId, user.id))
        .orderBy(desc(bookmark.createdAt))
        .limit(5),
      db
        .select({ id: chatThread.id, title: chatThread.title, updatedAt: chatThread.updatedAt })
        .from(chatThread)
        .where(and(eq(chatThread.userId, user.id), isNull(chatThread.hiddenAt)))
        .orderBy(desc(chatThread.updatedAt))
        .limit(5),
      getBooks(activeTranslation),
    ]);

  const readByBook = new Map(perBook.map((r) => [r.osis, r.read]));
  const bookProgress = books.map((b) => ({
    osis: b.osis,
    name: b.name,
    testament: b.testament,
    read: Math.min(readByBook.get(b.osis) ?? 0, b.chapterCount),
    total: b.chapterCount,
  }));
  const testaments = (["OT", "DC", "NT"] as const)
    .map((t) => {
      const rows = bookProgress.filter((b) => b.testament === t);
      return {
        testament: t,
        read: rows.reduce((s, r) => s + r.read, 0),
        total: rows.reduce((s, r) => s + r.total, 0),
      };
    })
    .filter((t) => t.total > 0);

  return {
    today,
    position,
    activeTranslation,
    streak: computeStreak(
      dateRows.map((r) => r.day),
      today,
    ),
    minutesThisWeek: Math.floor(minutesRow[0].seconds / 60),
    testaments,
    bookProgress,
    assignment,
    recentHighlights,
    recentNotes,
    recentBookmarks,
    recentThreads,
  };
}
