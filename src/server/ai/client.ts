import "server-only";
import OpenAI from "openai";
import { EMBEDDING_DIMENSIONS } from "@/db/schema";

/**
 * Server-only OpenAI-compatible client. The key never leaves the server and
 * this module must never be imported by a Client Component.
 */

export interface AiConfig {
  baseURL: string;
  apiKey: string;
  chatModel: string;
  embedModel: string;
  embedDimensions: number;
  /** Optional reasoning_effort for models that "think" (e.g. Gemini: "minimal"). Empty = not sent. */
  reasoningEffort: "none" | "minimal" | "low" | "medium" | "high" | null;
}

const REASONING_EFFORTS = ["none", "minimal", "low", "medium", "high"] as const;

export function aiConfig(): AiConfig {
  return {
    baseURL: process.env.AI_BASE_URL || "https://api.openai.com/v1",
    apiKey: process.env.AI_API_KEY ?? "",
    chatModel: process.env.AI_CHAT_MODEL || "gpt-4o-mini",
    embedModel: process.env.AI_EMBED_MODEL || "text-embedding-3-small",
    embedDimensions: Number(process.env.AI_EMBED_DIMENSIONS || EMBEDDING_DIMENSIONS),
    reasoningEffort: REASONING_EFFORTS.find((e) => e === process.env.AI_REASONING_EFFORT) ?? null,
  };
}

/** True when chat can run. The UI disables AI actions (with a clear note) otherwise. */
export function aiEnabled(): boolean {
  const c = aiConfig();
  return Boolean(c.apiKey && c.chatModel);
}

let client: OpenAI | null = null;

export function getAI(): OpenAI {
  if (!aiEnabled()) throw new Error("AI is not configured (AI_API_KEY is empty).");
  if (!client) {
    const c = aiConfig();
    client = new OpenAI({ apiKey: c.apiKey, baseURL: c.baseURL, maxRetries: 1, timeout: 60_000 });
  }
  return client;
}

/** Embeds query text on the request path (questions only — verses are embedded offline). */
export async function embedQuery(text: string): Promise<number[]> {
  const c = aiConfig();
  const res = await getAI().embeddings.create({
    model: c.embedModel,
    input: text.slice(0, 2000),
    ...(c.embedDimensions ? { dimensions: c.embedDimensions } : {}),
  });
  const vec = res.data[0]?.embedding;
  if (!vec || vec.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(`Embedding model returned ${vec?.length ?? 0} dimensions; expected ${EMBEDDING_DIMENSIONS}.`);
  }
  return vec;
}
