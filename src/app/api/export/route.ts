import { getSessionUser } from "@/server/auth";
import { exportUserData } from "@/server/account/export";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** "Export my data": everything stored about the signed-in reader, as JSON. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in required." }, { status: 401 });
  const data = await exportUserData(user.id);
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="lumen-export-${stamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
