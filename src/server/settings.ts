import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { appSetting } from "@/db/schema";

export const aiLimitsSchema = z.object({
  /** Requests per rolling 24h for a signed-out browser (by IP). */
  anonDaily: z.int().min(0).max(1000),
  /** Requests per rolling 24h per signed-in reader. */
  userDaily: z.int().min(0).max(10000),
  /** Burst limit per user or IP per minute. */
  perMinute: z.int().min(1).max(120),
  /** Ceiling for all requests from one IP per 24h (stops account farming). */
  ipDaily: z.int().min(0).max(100000),
  /** Semantic search queries per IP per 24h. */
  semanticDaily: z.int().min(0).max(10000),
});

export type AiLimits = z.infer<typeof aiLimitsSchema>;

export const DEFAULT_AI_LIMITS: AiLimits = {
  anonDaily: 10,
  userDaily: 150,
  perMinute: 6,
  ipDaily: 500,
  semanticDaily: 60,
};

const AI_LIMITS_KEY = "ai_limits";

export async function getAiLimits(): Promise<AiLimits> {
  const [row] = await db.select().from(appSetting).where(eq(appSetting.key, AI_LIMITS_KEY));
  const parsed = aiLimitsSchema.safeParse({ ...DEFAULT_AI_LIMITS, ...(row?.value as object | undefined) });
  return parsed.success ? parsed.data : DEFAULT_AI_LIMITS;
}

export async function saveAiLimits(limits: AiLimits, actorId: string): Promise<void> {
  await db
    .insert(appSetting)
    .values({ key: AI_LIMITS_KEY, value: limits, updatedBy: actorId })
    .onConflictDoUpdate({ target: appSetting.key, set: { value: limits, updatedBy: actorId, updatedAt: new Date() } });
}
