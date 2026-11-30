import { getSessionUser } from "@/server/auth";
import { chatRequestSchema, handleChat } from "@/server/ai/stream";
import { clientIp, hashIp } from "@/server/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Streaming Explain, Help me understand, and freeform questions (NDJSON).
 * Server Actions are a poor fit for token streams, so this is a Route Handler.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected a JSON body." }, { status: 400 });
  }
  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  }
  const user = await getSessionUser();
  return handleChat(parsed.data, {
    user,
    ipHash: hashIp(clientIp(request.headers)),
    signal: request.signal,
  });
}
