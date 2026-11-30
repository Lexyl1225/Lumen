"use server";
import "server-only";

import { and, count, desc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { chatThread, plan, planDay, promptVersion, session, translation, userProfile } from "@/db/schema";
import { ActionError, runAction } from "../action";
import { requirePermission } from "../auth";
import { purgeExplanationCache } from "../ai/cache";
import { audit } from "../audit";
import { decideRoleChange, decideSuspension } from "../policy";
import { aiLimitsSchema, saveAiLimits } from "../settings";
import { parsePlanDays } from "@/lib/plan-text";
import { getUnionChapterMap } from "./queries";

/* ───────────── Users ───────────── */

export async function setUserRole(input: unknown) {
  const schema = z.object({ userId: z.string().min(1).max(64), role: z.enum(["reader", "editor", "admin"]) });
  return runAction(schema, input, async ({ userId, role }) => {
    const actor = await requirePermission("roles.change");
    await db.transaction(async (tx) => {
      // Lock the admin rows so two concurrent demotions cannot leave zero admins.
      const admins = await tx
        .select({ userId: userProfile.userId })
        .from(userProfile)
        .where(eq(userProfile.role, "admin"))
        .for("update");
      const [target] = await tx.select().from(userProfile).where(eq(userProfile.userId, userId)).for("update");
      if (!target) throw new ActionError("User not found.");
      const decision = decideRoleChange({ actorRole: actor.role, targetRole: target.role, newRole: role, adminCount: admins.length });
      if (!decision.ok) throw new ActionError(decision.reason, "conflict");
      if (target.role === role) return;
      await tx.update(userProfile).set({ role }).where(eq(userProfile.userId, userId));
      await audit(actor, "role.change", { type: "user", id: userId }, { from: target.role, to: role }, tx);
    });
    revalidatePath("/admin/users");
    return null;
  });
}

export async function setUserSuspended(input: unknown) {
  const schema = z.object({ userId: z.string().min(1).max(64), suspend: z.boolean() });
  return runAction(schema, input, async ({ userId, suspend }) => {
    const actor = await requirePermission("users.suspend");
    await db.transaction(async (tx) => {
      const [target] = await tx.select().from(userProfile).where(eq(userProfile.userId, userId)).for("update");
      if (!target) throw new ActionError("User not found.");
      const [{ n }] = await tx
        .select({ n: count() })
        .from(userProfile)
        .where(and(eq(userProfile.role, "admin"), sql`${userProfile.suspendedAt} is null`));
      const decision = decideSuspension({
        actorRole: actor.role,
        actorId: actor.id,
        targetId: userId,
        targetRole: target.role,
        suspend,
        activeAdminCount: n,
      });
      if (!decision.ok) throw new ActionError(decision.reason, "conflict");
      await tx.update(userProfile).set({ suspendedAt: suspend ? new Date() : null }).where(eq(userProfile.userId, userId));
      if (suspend) await tx.delete(session).where(eq(session.userId, userId));
      await audit(actor, suspend ? "user.suspend" : "user.unsuspend", { type: "user", id: userId }, undefined, tx);
    });
    revalidatePath("/admin/users");
    return null;
  });
}

/* ───────────── Translations (visibility only; the import script is the only ingest path) ───────────── */

export async function setTranslationEnabled(input: unknown) {
  const schema = z.object({ slug: z.string().regex(/^[a-z0-9-]{2,32}$/), enabled: z.boolean() });
  return runAction(schema, input, async ({ slug, enabled }) => {
    const actor = await requirePermission("translations.manage");
    if (!enabled) {
      const [{ n }] = await db.select({ n: count() }).from(translation).where(eq(translation.enabled, true));
      if (n <= 1) throw new ActionError("At least one translation must stay enabled.", "conflict");
    }
    const [row] = await db.update(translation).set({ enabled }).where(eq(translation.slug, slug)).returning({ slug: translation.slug });
    if (!row) throw new ActionError("Translation not found.");
    await audit(actor, enabled ? "translation.enable" : "translation.disable", { type: "translation", id: slug });
    revalidatePath("/admin/translations");
    revalidatePath("/", "layout");
    return null;
  });
}

/* ───────────── Reading plans (editor+) ───────────── */

export async function savePlan(input: unknown) {
  const schema = z.object({
    id: z.int().positive().optional(),
    slug: z.string().trim().regex(/^[a-z0-9-]{3,48}$/, "Slug: 3–48 lowercase letters, digits, or dashes."),
    name: z.string().trim().min(3).max(80),
    description: z.string().trim().max(500),
    published: z.boolean(),
    daysText: z.string().max(200_000),
  });
  return runAction(schema, input, async (values) => {
    const actor = await requirePermission("plans.manage");
    const parsed = parsePlanDays(values.daysText, await getUnionChapterMap());
    if (!parsed.ok) throw new ActionError(parsed.error);

    const planId = await db.transaction(async (tx) => {
      let id = values.id;
      const fields = {
        slug: values.slug,
        name: values.name,
        description: values.description,
        published: values.published,
        dayCount: parsed.dayCount,
      };
      if (id) {
        const [row] = await tx.update(plan).set(fields).where(eq(plan.id, id)).returning({ id: plan.id });
        if (!row) throw new ActionError("Plan not found.");
        await tx.delete(planDay).where(eq(planDay.planId, id));
      } else {
        const [clash] = await tx.select({ id: plan.id }).from(plan).where(eq(plan.slug, values.slug));
        if (clash) throw new ActionError("A plan with that slug already exists.", "conflict");
        const [row] = await tx
          .insert(plan)
          .values({ ...fields, kind: "custom", createdBy: actor.id })
          .returning({ id: plan.id });
        id = row.id;
      }
      for (let i = 0; i < parsed.rows.length; i += 1000) {
        await tx.insert(planDay).values(parsed.rows.slice(i, i + 1000).map((r) => ({ ...r, planId: id! })));
      }
      await audit(actor, values.id ? "plan.update" : "plan.create", { type: "plan", id }, { slug: values.slug, days: parsed.dayCount }, tx);
      return id!;
    });
    revalidatePath("/admin/plans");
    revalidatePath("/dashboard/plans");
    return { id: planId };
  });
}

export async function deletePlan(input: unknown) {
  return runAction(z.object({ id: z.int().positive() }), input, async ({ id }) => {
    const actor = await requirePermission("plans.manage");
    const [row] = await db.delete(plan).where(eq(plan.id, id)).returning({ slug: plan.slug });
    if (!row) throw new ActionError("Plan not found.");
    await audit(actor, "plan.delete", { type: "plan", id }, { slug: row.slug });
    revalidatePath("/admin/plans");
    return null;
  });
}

/* ───────────── Bot ───────────── */

export async function savePromptVersion(input: unknown) {
  const schema = z.object({
    systemPrompt: z.string().trim().min(50, "The system prompt is too short.").max(20_000),
    model: z.string().trim().min(1).max(100),
    temperature: z.number().min(0).max(0.7),
    note: z.string().trim().max(200).optional(),
  });
  return runAction(schema, input, async (values) => {
    const actor = await requirePermission("prompts.edit");
    // Saving never overwrites history: each save is a new version.
    const version = await db.transaction(async (tx) => {
      await tx.execute(sql`lock table ${promptVersion} in share row exclusive mode`);
      const [latest] = await tx.select({ v: promptVersion.version }).from(promptVersion).orderBy(desc(promptVersion.version)).limit(1);
      const next = (latest?.v ?? 0) + 1;
      await tx.insert(promptVersion).values({ ...values, note: values.note || null, version: next, createdBy: actor.id });
      await audit(actor, "prompt.version", { type: "prompt_version", id: next }, { model: values.model, temperature: values.temperature }, tx);
      return next;
    });
    revalidatePath("/admin/bot");
    return { version };
  });
}

export async function saveLimits(input: unknown) {
  return runAction(aiLimitsSchema, input, async (limits) => {
    const actor = await requirePermission("limits.change");
    await saveAiLimits(limits, actor.id);
    await audit(actor, "limits.change", { type: "app_setting", id: "ai_limits" }, limits);
    revalidatePath("/admin/bot");
    return null;
  });
}

export async function purgeCache(input: unknown) {
  return runAction(z.object({}).optional(), input, async () => {
    const actor = await requirePermission("cache.purge");
    const removed = await purgeExplanationCache();
    await audit(actor, "cache.purge", { type: "explanation_cache" }, { removed });
    revalidatePath("/admin/bot");
    return { removed };
  });
}

/* ───────────── Moderation ───────────── */

export async function setThreadHidden(input: unknown) {
  const schema = z.object({ threadId: z.uuid(), hidden: z.boolean() });
  return runAction(schema, input, async ({ threadId, hidden }) => {
    const actor = await requirePermission("moderation.manage");
    const [row] = await db
      .update(chatThread)
      .set({ hiddenAt: hidden ? new Date() : null, hiddenBy: hidden ? actor.id : null })
      .where(eq(chatThread.id, threadId))
      .returning({ id: chatThread.id });
    if (!row) throw new ActionError("Thread not found.");
    await audit(actor, hidden ? "thread.hide" : "thread.unhide", { type: "chat_thread", id: threadId });
    revalidatePath("/admin/moderation");
    return null;
  });
}

export async function clearThreadFlag(input: unknown) {
  return runAction(z.object({ threadId: z.uuid() }), input, async ({ threadId }) => {
    const actor = await requirePermission("moderation.manage");
    await db.update(chatThread).set({ flagged: false, reportedAt: null }).where(eq(chatThread.id, threadId));
    await audit(actor, "thread.clear_flag", { type: "chat_thread", id: threadId });
    revalidatePath("/admin/moderation");
    return null;
  });
}
