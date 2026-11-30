"use server";
import "server-only";

import { and, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/db/client";
import { chatThread, user as userTable, userProfile } from "@/db/schema";
import { isValidTimezone } from "@/lib/dates";
import { ActionError, runAction } from "../action";
import { auth, requireUser } from "../auth";
import { tradition, uiLanguage } from "../validation";

export async function saveSettings(input: unknown) {
  const schema = z.object({
    tradition,
    uiLanguage,
    timezone: z.string().min(1).max(64).refine(isValidTimezone, "Unknown timezone."),
  });
  return runAction(schema, input, async (values) => {
    const me = await requireUser();
    await db.update(userProfile).set(values).where(eq(userProfile.userId, me.id));
    revalidatePath("/dashboard");
    return null;
  });
}

/**
 * Deletes the account. Foreign keys cascade to the profile, progress,
 * sessions, notes, highlights, bookmarks, enrollments, chats and usage rows.
 */
export async function deleteAccount(input: unknown) {
  const schema = z.object({ confirm: z.literal("DELETE", { error: "Type DELETE to confirm." }) });
  return runAction(schema, input, async () => {
    const me = await requireUser();
    if (me.role === "admin") {
      const [{ n }] = await db.select({ n: count() }).from(userProfile).where(eq(userProfile.role, "admin"));
      if (n <= 1) throw new ActionError("You are the last admin. Promote another admin before deleting this account.", "conflict");
    }
    try {
      await auth.api.signOut({ headers: await headers() });
    } catch {
      /* the session row is deleted with the user anyway */
    }
    await db.delete(userTable).where(eq(userTable.id, me.id));
    return null;
  });
}

/** A reader can report one of their own threads to moderation. */
export async function reportThread(input: unknown) {
  const schema = z.object({ threadId: z.uuid(), reason: z.string().trim().max(300).optional() });
  return runAction(schema, input, async ({ threadId, reason }) => {
    const me = await requireUser();
    const [row] = await db
      .update(chatThread)
      .set({ reportedAt: new Date(), flagged: true, flagReason: reason ? `report: ${reason}` : "report" })
      .where(and(eq(chatThread.id, threadId), eq(chatThread.userId, me.id)))
      .returning({ id: chatThread.id });
    if (!row) throw new ActionError("Thread not found.");
    revalidatePath("/dashboard/history");
    return null;
  });
}

export async function deleteThread(input: unknown) {
  return runAction(z.object({ threadId: z.uuid() }), input, async ({ threadId }) => {
    const me = await requireUser();
    await db.delete(chatThread).where(and(eq(chatThread.id, threadId), eq(chatThread.userId, me.id)));
    revalidatePath("/dashboard/history");
    revalidatePath("/dashboard");
    return null;
  });
}

