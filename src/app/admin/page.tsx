import Link from "next/link";
import { Card, CardTitle } from "@/components/ui/card";
import { getOverview } from "@/server/admin/queries";
import { requirePagePermission } from "@/server/auth";
import { can } from "@/server/policy";

export const runtime = "nodejs";

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <Card>
      <CardTitle>{label}</CardTitle>
      <p className="mt-2 font-serif text-3xl font-semibold tabular-nums">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </Card>
  );
}

export default async function AdminOverview() {
  const user = await requirePagePermission("admin.access", "/admin");
  if (!can(user.role, "overview.view")) {
    return (
      <Card>
        <CardTitle>Editor tools</CardTitle>
        <p className="mt-2">
          Editors manage <Link href="/admin/plans" className="text-accent underline">reading plans</Link> and can{" "}
          <Link href="/admin/bot" className="text-accent underline">purge the explanation cache</Link>.
        </p>
      </Card>
    );
  }
  const o = await getOverview();
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Stat label="Readers" value={o.readers.toLocaleString()} hint={o.suspended ? `${o.suspended} suspended` : undefined} />
      <Stat label="Chapters completed today" value={o.chaptersCompletedToday.toLocaleString()} hint="Asia/Manila date" />
      <Stat label="AI spend units (24h)" value={o.aiSpendUnits24h.toLocaleString()} hint="1 unit = 1,000 tokens" />
      <Stat
        label="AI error rate (24h)"
        value={`${(o.errorRate24h * 100).toFixed(1)}%`}
        hint={`${o.aiRequests24h} requests · ${o.aiCached24h} cached · ${o.aiRateLimited24h} rate-limited`}
      />
      <Stat label="Active plan enrollments" value={o.activeEnrollments} />
      <Stat label="Flagged or reported threads" value={o.flaggedThreads} />
      <Stat label="Study aid" value={o.aiEnabled ? "On" : "Off"} hint={o.aiEnabled ? undefined : "Set AI_API_KEY to enable"} />
    </div>
  );
}
