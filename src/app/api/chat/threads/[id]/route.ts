import { z } from "zod";
import { getSessionUser } from "@/server/auth";
import { getThreadForUser } from "@/server/ai/stream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** A signed-in reader's own thread, for reopening it in the widget. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = z.uuid().safeParse((await params).id);
  if (!parsed.success) return Response.json({ error: "Not found." }, { status: 404 });
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
  const result = await getThreadForUser(user.id, parsed.data);
  if (!result) return Response.json({ error: "Not found." }, { status: 404 });
  return Response.json(
    {
      id: result.thread.id,
      title: result.thread.title,
      translationId: result.thread.translationId,
      messages: result.messages,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
