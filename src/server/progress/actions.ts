"use server";
import "server-only";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import {
  bookmark,
  chapterProgress,
  highlight,
  note,
  plan,
  planEnrollment,
  readingPosition,
  readingSession,
  userProfile,
} from "@/db/schema";
import { localDate } from "@/lib/dates";
import { readHref, verseId } from "@/lib/verse-id";
import { runAction, ActionError } from "../action";
import { requireUser } from "../auth";
import { findBook, getTranslation, getVerseRange } from "../bible/queries";
import { chapterRef, highlightColor, readerPrefs, verseNo, verseRange } from "../validation";

/** Session credit cap: 2 hours of visible reading per session. */
const SESSION_CAP_SECONDS = 2 * 60 * 60;
/** A heartbeat may report at most this many seconds. */
const MAX_BEAT_SECONDS = 60;

async function assertChapter(translationId: string, osis: string, chapter: number) {
  const t = await getTranslation(translationId);
  const b = t ? await findBook(t.slug, osis) : null;
  if (!t || !b || chapter > b.chapterCount) throw new ActionError("That chapter does not exist.");
  return { translation: t, book: b };
}

function chapterPath(translation: string, osis: string, chapter: number) {
  return readHref(translation, osis, chapter);
}

/* ───────────── Mark read (explicit; never automatic) ───────────── */

export async function markChapterRead(input: unknown) {
  return runAction(chapterRef, input, async ({ translation, osis, chapter }) => {
    const user = await requireUser();
    await assertChapter(translation, osis, chapter);
    const today = localDate(new Date(), user.timezone);

    const [existing] = await db
      .select({ id: chapterProgress.id })
      .from(chapterProgress)
      .where(
        and(
          eq(chapterProgress.userId, user.id),
          eq(chapterProgress.translationId, translation),
          eq(chapterProgress.osis, osis),
          eq(chapterProgress.chapter, chapter),
          sql`(${chapterProgress.completedAt} at time zone ${user.timezone})::date = ${today}::date`,
        ),
      )
      .limit(1);
    if (!existing) {
      await db.insert(chapterProgress).values({ userId: user.id, translationId: translation, osis, chapter });
    }
    revalidatePath(chapterPath(translation, osis, chapter));
    revalidatePath("/dashboard");
    return { readToday: true };
  });
}

export async function unmarkChapterRead(input: unknown) {
  const schema = chapterRef.extend({ scope: z.enum(["today", "all"]) });
  return runAction(schema, input, async ({ translation, osis, chapter, scope }) => {
    const user = await requireUser();
    const today = localDate(new Date(), user.timezone);
    await db
      .delete(chapterProgress)
      .where(
        and(
          eq(chapterProgress.userId, user.id),
          eq(chapterProgress.translationId, translation),
          eq(chapterProgress.osis, osis),
          eq(chapterProgress.chapter, chapter),
          scope === "today"
            ? sql`(${chapterProgress.completedAt} at time zone ${user.timezone})::date = ${today}::date`
            : undefined,
        ),
      );
    revalidatePath(chapterPath(translation, osis, chapter));
    revalidatePath("/dashboard");
    return null;
  });
}

/* ───────────── Dwell time (visible only, capped) ───────────── */

export async function startReadingSession(input: unknown) {
  return runAction(chapterRef, input, async ({ translation, osis, chapter }) => {
    const user = await requireUser();
    await assertChapter(translation, osis, chapter);
    const [row] = await db
      .insert(readingSession)
      .values({ userId: user.id, translationId: translation, osis, chapter })
      .returning({ id: readingSession.id });
    return { sessionId: row.id };
  });
}

export async function recordReadingTime(input: unknown) {
  const schema = z.object({ sessionId: z.uuid(), seconds: z.int().min(1).max(MAX_BEAT_SECONDS) });
  return runAction(schema, input, async ({ sessionId, seconds }) => {
    const user = await requireUser();
    // The credit can never exceed wall-clock time since the last beat (plus a little slack),
    // so a client cannot inflate minutes by sending beats faster than real time.
    const [row] = await db
      .update(readingSession)
      .set({
        visibleSeconds: sql`least(${SESSION_CAP_SECONDS}, ${readingSession.visibleSeconds} + least(${seconds}, greatest(0, ceil(extract(epoch from (now() - ${readingSession.lastBeatAt})))::int + 5)))`,
        lastBeatAt: sql`now()`,
      })
      .where(and(eq(readingSession.id, sessionId), eq(readingSession.userId, user.id)))
      .returning({ visibleSeconds: readingSession.visibleSeconds });
    if (!row) throw new ActionError("Unknown reading session.");
    return { visibleSeconds: row.visibleSeconds };
  });
}

/* ───────────── Resume position ───────────── */

export async function saveReadingPosition(input: unknown) {
  const schema = chapterRef.extend({ verse: verseNo, scroll: z.number().min(0).max(1) });
  return runAction(schema, input, async ({ translation, osis, chapter, verse, scroll }) => {
    const user = await requireUser();
    await assertChapter(translation, osis, chapter);
    const values = { translationId: translation, osis, chapter, verse, scroll, updatedAt: new Date() };
    await db
      .insert(readingPosition)
      .values({ userId: user.id, ...values })
      .onConflictDoUpdate({ target: readingPosition.userId, set: values });
    return null;
  });
}

/* ───────────── Highlights ───────────── */

export async function setHighlight(input: unknown) {
  const schema = z.object({ range: verseRange, color: highlightColor.nullable() });
  return runAction(schema, input, async ({ range, color }) => {
    const user = await requireUser();
    const verses = await getVerseRange(range.translation, range.osis, range.chapter, range.start, range.end);
    if (!verses.length) throw new ActionError("No verses in that range.");
    const ids = verses.map((v) => v.id);
    if (color == null) {
      await db.delete(highlight).where(and(eq(highlight.userId, user.id), inArray(highlight.verseId, ids)));
    } else {
      await db
        .insert(highlight)
        .values(ids.map((verseId) => ({ userId: user.id, verseId, color })))
        .onConflictDoUpdate({ target: [highlight.userId, highlight.verseId], set: { color, updatedAt: new Date() } });
    }
    revalidatePath(chapterPath(range.translation, range.osis, range.chapter));
    return { count: ids.length };
  });
}

export async function deleteHighlight(input: unknown) {
  return runAction(z.object({ id: z.int().positive() }), input, async ({ id }) => {
    const user = await requireUser();
    await db.delete(highlight).where(and(eq(highlight.id, id), eq(highlight.userId, user.id)));
    revalidatePath("/dashboard");
    return null;
  });
}

/* ───────────── Notes (private markdown) ───────────── */

export async function saveNote(input: unknown) {
  const schema = z.object({
    id: z.int().positive().optional(),
    range: verseRange,
    body: z.string().trim().min(1, "Write something first.").max(10_000),
  });
  return runAction(schema, input, async ({ id, range, body }) => {
    const user = await requireUser();
    const verses = await getVerseRange(range.translation, range.osis, range.chapter, range.start, range.end);
    if (!verses.length) throw new ActionError("No verses in that range.");
    if (id) {
      const [row] = await db
        .update(note)
        .set({ body })
        .where(and(eq(note.id, id), eq(note.userId, user.id)))
        .returning({ id: note.id });
      if (!row) throw new ActionError("Note not found.");
    } else {
      await db.insert(note).values({
        userId: user.id,
        translationId: range.translation,
        osis: range.osis,
        chapter: range.chapter,
        verseStart: range.start,
        verseEnd: range.end,
        body,
      });
    }
    revalidatePath(chapterPath(range.translation, range.osis, range.chapter));
    revalidatePath("/dashboard/notes");
    return null;
  });
}

export async function updateNote(input: unknown) {
  const schema = z.object({ id: z.int().positive(), body: z.string().trim().min(1).max(10_000) });
  return runAction(schema, input, async ({ id, body }) => {
    const user = await requireUser();
    const [row] = await db
      .update(note)
      .set({ body })
      .where(and(eq(note.id, id), eq(note.userId, user.id)))
      .returning({ id: note.id });
    if (!row) throw new ActionError("Note not found.");
    revalidatePath("/dashboard/notes");
    return null;
  });
}

export async function deleteNote(input: unknown) {
  return runAction(z.object({ id: z.int().positive() }), input, async ({ id }) => {
    const user = await requireUser();
    await db.delete(note).where(and(eq(note.id, id), eq(note.userId, user.id)));
    revalidatePath("/dashboard/notes");
    revalidatePath("/dashboard");
    return null;
  });
}

/* ───────────── Bookmarks (one per verse per user) ───────────── */

export async function toggleBookmark(input: unknown) {
  const schema = chapterRef.extend({ verse: verseNo, label: z.string().trim().max(80).optional() });
  return runAction(schema, input, async ({ translation, osis, chapter, verse, label }) => {
    const user = await requireUser();
    const [v] = await getVerseRange(translation, osis, chapter, verse, verse);
    if (!v) throw new ActionError("That verse does not exist.");
    const id = verseId(translation, osis, chapter, verse);
    const removed = await db
      .delete(bookmark)
      .where(and(eq(bookmark.userId, user.id), eq(bookmark.verseId, id)))
      .returning({ id: bookmark.id });
    if (!removed.length) {
      await db.insert(bookmark).values({ userId: user.id, verseId: id, label: label || null });
    }
    revalidatePath(chapterPath(translation, osis, chapter));
    revalidatePath("/dashboard");
    return { bookmarked: removed.length === 0 };
  });
}

export async function updateBookmarkLabel(input: unknown) {
  const schema = z.object({ id: z.int().positive(), label: z.string().trim().max(80) });
  return runAction(schema, input, async ({ id, label }) => {
    const user = await requireUser();
    await db
      .update(bookmark)
      .set({ label: label || null })
      .where(and(eq(bookmark.id, id), eq(bookmark.userId, user.id)));
    revalidatePath("/dashboard");
    return null;
  });
}

export async function deleteBookmark(input: unknown) {
  return runAction(z.object({ id: z.int().positive() }), input, async ({ id }) => {
    const user = await requireUser();
    await db.delete(bookmark).where(and(eq(bookmark.id, id), eq(bookmark.userId, user.id)));
    revalidatePath("/dashboard");
    return null;
  });
}

/* ───────────── Reader chrome preferences ───────────── */

export async function saveReaderPrefs(input: unknown) {
  return runAction(readerPrefs, input, async (prefs) => {
    const user = await requireUser();
    await db.update(userProfile).set({ prefs }).where(eq(userProfile.userId, user.id));
    return null;
  });
}

/* ───────────── Reading plans (one active plan) ───────────── */

export async function enrollInPlan(input: unknown) {
  return runAction(z.object({ planId: z.int().positive() }), input, async ({ planId }) => {
    const user = await requireUser();
    const [p] = await db.select({ id: plan.id }).from(plan).where(and(eq(plan.id, planId), eq(plan.published, true)));
    if (!p) throw new ActionError("That plan is not available.");
    const startedOn = localDate(new Date(), user.timezone);
    await db.transaction(async (tx) => {
      await tx
        .update(planEnrollment)
        .set({ active: false })
        .where(and(eq(planEnrollment.userId, user.id), eq(planEnrollment.active, true)));
      await tx.insert(planEnrollment).values({ userId: user.id, planId, startedOn, active: true });
    });
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/plans");
    return null;
  });
}

export async function leavePlan(input: unknown) {
  return runAction(z.object({}), input ?? {}, async () => {
    const user = await requireUser();
    await db
      .update(planEnrollment)
      .set({ active: false })
      .where(and(eq(planEnrollment.userId, user.id), eq(planEnrollment.active, true)));
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/plans");
    return null;
  });
}
