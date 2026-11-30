import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import {
  bookmark,
  chapterProgress,
  chatMessage,
  chatThread,
  highlight,
  note,
  planEnrollment,
  readingPosition,
  readingSession,
  user,
  userProfile,
} from "@/db/schema";

/** Everything stored about one reader. Scoped strictly by the session user id. */
export async function exportUserData(userId: string) {
  const [account] = await db
    .select({ id: user.id, email: user.email, name: user.name, createdAt: user.createdAt })
    .from(user)
    .where(eq(user.id, userId));
  const [profile, position, progress, sessions, highlights, notes, bookmarks, enrollments, threads] = await Promise.all([
    db.select().from(userProfile).where(eq(userProfile.userId, userId)),
    db.select().from(readingPosition).where(eq(readingPosition.userId, userId)),
    db.select().from(chapterProgress).where(eq(chapterProgress.userId, userId)).orderBy(asc(chapterProgress.completedAt)),
    db.select().from(readingSession).where(eq(readingSession.userId, userId)).orderBy(asc(readingSession.startedAt)),
    db.select().from(highlight).where(eq(highlight.userId, userId)),
    db.select().from(note).where(eq(note.userId, userId)),
    db.select().from(bookmark).where(eq(bookmark.userId, userId)),
    db.select().from(planEnrollment).where(eq(planEnrollment.userId, userId)),
    db.select().from(chatThread).where(eq(chatThread.userId, userId)).orderBy(asc(chatThread.createdAt)),
  ]);
  const messages = threads.length
    ? await db
        .select({
          threadId: chatMessage.threadId,
          role: chatMessage.role,
          content: chatMessage.content,
          mode: chatMessage.mode,
          pinRef: chatMessage.pinRef,
          citations: chatMessage.citations,
          createdAt: chatMessage.createdAt,
        })
        .from(chatMessage)
        .where(inArray(chatMessage.threadId, threads.map((t) => t.id)))
        .orderBy(asc(chatMessage.createdAt))
    : [];

  return {
    exportedAt: new Date().toISOString(),
    format: "lumen-export/1",
    account,
    profile: profile[0] ?? null,
    readingPosition: position[0] ?? null,
    chapterProgress: progress,
    readingSessions: sessions,
    highlights,
    notes,
    bookmarks,
    planEnrollments: enrollments,
    chatThreads: threads.map((t) => ({
      id: t.id,
      title: t.title,
      createdAt: t.createdAt,
      messages: messages.filter((m) => m.threadId === t.id).map(({ threadId: _omit, ...m }) => m),
    })),
  };
}
