import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { explanationCache, type ChatMode, type RetrievedChunkRecord, type Tradition } from "@/db/schema";

/** A cached explanation is served only when every part of this key matches. */
export interface CacheKey {
  translationId: string;
  startRef: string;
  endRef: string;
  mode: ChatMode;
  tradition: Tradition;
  uiLanguage: string;
  promptVersion: number;
}

function keyWhere(k: CacheKey) {
  return and(
    eq(explanationCache.translationId, k.translationId),
    eq(explanationCache.startRef, k.startRef),
    eq(explanationCache.endRef, k.endRef),
    eq(explanationCache.mode, k.mode),
    eq(explanationCache.tradition, k.tradition),
    eq(explanationCache.uiLanguage, k.uiLanguage),
    eq(explanationCache.promptVersion, k.promptVersion),
  );
}

export async function getCachedExplanation(k: CacheKey) {
  const [row] = await db.select().from(explanationCache).where(keyWhere(k));
  if (row) {
    await db
      .update(explanationCache)
      .set({ hits: sql`${explanationCache.hits} + 1` })
      .where(eq(explanationCache.id, row.id));
  }
  return row ?? null;
}

export async function putCachedExplanation(
  k: CacheKey,
  value: { content: string; citations: string[]; retrieval: RetrievedChunkRecord[]; model: string },
): Promise<void> {
  await db
    .insert(explanationCache)
    .values({ ...k, ...value })
    .onConflictDoUpdate({
      target: [
        explanationCache.translationId,
        explanationCache.startRef,
        explanationCache.endRef,
        explanationCache.mode,
        explanationCache.tradition,
        explanationCache.uiLanguage,
        explanationCache.promptVersion,
      ],
      set: { ...value, createdAt: new Date() },
    });
}

export async function purgeExplanationCache(): Promise<number> {
  const rows = await db.delete(explanationCache).returning({ id: explanationCache.id });
  return rows.length;
}
