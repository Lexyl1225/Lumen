import Link from "next/link";
import { getAuditLog } from "@/server/admin/queries";
import { requirePagePermission } from "@/server/auth";

export const runtime = "nodejs";

export default async function AdminAudit({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requirePagePermission("audit.view", "/admin/audit");
  const page = Math.max(1, Number((await searchParams).page ?? 1) || 1);
  const rows = await getAuditLog(page);

  return (
    <section>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <thead className="border-b border-rule text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="py-2 pr-3">When (UTC)</th>
              <th className="py-2 pr-3">Who</th>
              <th className="py-2 pr-3">Action</th>
              <th className="py-2 pr-3">Target</th>
              <th className="py-2">Detail</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="py-2 pr-3 tabular-nums text-muted">{r.createdAt.toISOString().slice(0, 19).replace("T", " ")}</td>
                <td className="py-2 pr-3">{r.actorEmail ?? "—"}</td>
                <td className="py-2 pr-3 font-medium">{r.action}</td>
                <td className="py-2 pr-3">
                  {r.targetType}
                  {r.targetId ? ` · ${r.targetId}` : ""}
                </td>
                <td className="py-2 font-mono text-xs text-muted">{r.detail ? JSON.stringify(r.detail) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 ? <p className="mt-4 text-muted">No entries.</p> : null}
      <nav aria-label="Audit pages" className="mt-4 flex justify-between">
        {page > 1 ? <Link className="min-h-11 py-3 text-sm underline" href={`/admin/audit?page=${page - 1}`}>← Newer</Link> : <span />}
        {rows.length === 50 ? <Link className="min-h-11 py-3 text-sm underline" href={`/admin/audit?page=${page + 1}`}>Older →</Link> : <span />}
      </nav>
    </section>
  );
}
