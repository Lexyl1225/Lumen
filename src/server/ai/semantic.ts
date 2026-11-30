import "server-only";
import { headers } from "next/headers";
import type { BookInfo, VerseRow } from "../bible/queries";
import { getBooks, hasEmbeddings, vectorNeighbors } from "../bible/queries";
import { clientIp, hashIp } from "../request";
import { aiEnabled, aiConfig, embedQuery } from "./client";
import { checkAiLimit, logUsage } from "./limits";

export type SemanticResult =
  | { status: "ok"; hits: Array<VerseRow & { distance: number }> }
  | { status: "unavailable"; reason: string };

/** Semantic neighbours for the search page — a second result group, never a replacement for full text. */
export async function semanticSearch(params: {
  q: string;
  translationId: string;
  testament?: "OT" | "NT" | "DC";
  osis?: string;
  userId: string | null;
}): Promise<SemanticResult> {
  if (!aiEnabled()) return { status: "unavailable", reason: "Semantic search needs the AI endpoint, which this server has not configured." };
  if (!(await hasEmbeddings(params.translationId))) {
    return { status: "unavailable", reason: "Semantic results appear once verse embeddings have been generated for this translation." };
  }
  const ipHash = hashIp(clientIp(await headers()));
  const limit = await checkAiLimit({ userId: params.userId, ipHash, kind: "semantic" });
  if (!limit.ok) return { status: "unavailable", reason: limit.message };

  const started = Date.now();
  try {
    const vec = await embedQuery(params.q);
    let books: BookInfo[] | null = null;
    if (params.testament) books = await getBooks(params.translationId);
    const raw = await vectorNeighbors(vec, { translationId: params.translationId, limit: params.osis || params.testament ? 60 : 12 });
    const hits = raw
      .filter((h) => !params.osis || h.osis === params.osis)
      .filter((h) => !params.testament || books?.find((b) => b.osis === h.osis)?.testament === params.testament)
      .slice(0, 12);
    await logUsage({ userId: params.userId, ipHash, kind: "semantic", status: "ok", model: aiConfig().embedModel, tokensIn: Math.ceil(params.q.length / 4), latencyMs: Date.now() - started });
    return { status: "ok", hits };
  } catch (err) {
    console.error("[semantic]", err);
    await logUsage({ userId: params.userId, ipHash, kind: "semantic", status: "error", latencyMs: Date.now() - started });
    return { status: "unavailable", reason: "Semantic search is unavailable right now." };
  }
}
