import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { chatThread } from "@/db/schema";
import { getSessionUser } from "@/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The signed-in reader's recent threads, for the widget's history menu. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
  const threads = await db
    .select({ id: chatThread.id, title: chatThread.title, updatedAt: chatThread.updatedAt })
    .from(chatThread)
    .where(and(eq(chatThread.userId, user.id), isNull(chatThread.hiddenAt)))
    .orderBy(desc(chatThread.updatedAt))
    .limit(20);
  return Response.json({ threads }, { headers: { "Cache-Control": "no-store" } });
}
