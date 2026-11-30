import "server-only";
import { and, count, eq, gte, ne } from "drizzle-orm";
import { db } from "@/db/client";
import { aiUsage, type ChatMode } from "@/db/schema";
import { getAiLimits } from "../settings";

type UsageStatus = (typeof aiUsage.$inferInsert)["status"];

export type LimitDecision = { ok: true } | { ok: false; message: string; retryAfterSeconds: number };

async function countSince(filters: Parameters<typeof and>, since: Date): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(aiUsage)
    .where(and(...filters, gte(aiUsage.createdAt, since), ne(aiUsage.status, "rate_limited")));
  return row.n;
}

/**
 * Per-user and per-IP limits over the usage ledger. Signed-out readers get a
 * small daily allowance; admins change the numbers in /admin/bot.
 */
export async function checkAiLimit(input: { userId: string | null; ipHash: string; kind: "chat" | "semantic" }): Promise<LimitDecision> {
  const limits = await getAiLimits();
  const now = Date.now();
  const minuteAgo = new Date(now - 60_000);
  const dayAgo = new Date(now - 86_400_000);
  const kindFilter = eq(aiUsage.kind, input.kind);
  const who = input.userId ? eq(aiUsage.userId, input.userId) : eq(aiUsage.ipHash, input.ipHash);

  if (input.kind === "semantic") {
    const used = await countSince([kindFilter, eq(aiUsage.ipHash, input.ipHash)], dayAgo);
    return used >= limits.semanticDaily
      ? { ok: false, message: "Semantic search is resting for today. Full-text results are still available.", retryAfterSeconds: 3600 }
      : { ok: true };
  }

  const [burst, daily, ipDaily] = await Promise.all([
    countSince([kindFilter, who], minuteAgo),
    countSince([kindFilter, who], dayAgo),
    countSince([kindFilter, eq(aiUsage.ipHash, input.ipHash)], dayAgo),
  ]);

  if (burst >= limits.perMinute) {
    return { ok: false, message: "That’s a lot of questions in a minute. Please wait a moment and try again.", retryAfterSeconds: 60 };
  }
  const dailyLimit = input.userId ? limits.userDaily : limits.anonDaily;
  if (daily >= dailyLimit || ipDaily >= limits.ipDaily) {
    return {
      ok: false,
      message: input.userId
        ? "You’ve reached today’s study-aid limit. It resets over the next 24 hours."
        : "You’ve used today’s free questions. Sign in for a larger daily allowance.",
      retryAfterSeconds: 3600,
    };
  }
  return { ok: true };
}

/** Records usage — never the prompt or the answer text. */
export async function logUsage(entry: {
  userId: string | null;
  ipHash: string;
  kind: "chat" | "semantic" | "embed";
  mode?: ChatMode | null;
  status: UsageStatus;
  model?: string | null;
  tokensIn?: number;
  tokensOut?: number;
  latencyMs?: number;
}): Promise<void> {
  try {
    await db.insert(aiUsage).values({
      userId: entry.userId,
      ipHash: entry.ipHash,
      kind: entry.kind,
      mode: entry.mode ?? null,
      status: entry.status,
      model: entry.model ?? null,
      tokensIn: entry.tokensIn ?? 0,
      tokensOut: entry.tokensOut ?? 0,
      latencyMs: entry.latencyMs ?? null,
    });
  } catch (err) {
    console.error("[usage] failed to log", err);
  }
}
