import Link from "next/link";
import { PlanEditor } from "@/components/admin/PlanEditor";
import { ActionButton } from "@/components/ui/action-button";
import { Card, CardTitle } from "@/components/ui/card";
import { planDaysToText } from "@/lib/plan-text";
import { deletePlan } from "@/server/admin/actions";
import { getPlanForEdit, getPlansAdmin } from "@/server/admin/queries";
import { requirePagePermission } from "@/server/auth";

export const runtime = "nodejs";

export default async function AdminPlans({ searchParams }: { searchParams: Promise<{ edit?: string; new?: string }> }) {
  await requirePagePermission("plans.manage", "/admin/plans");
  const sp = await searchParams;
  const plans = await getPlansAdmin();
  const editing = sp.edit ? await getPlanForEdit(Number(sp.edit)) : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Plans</h2>
          <Link href="/admin/plans?new=1" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline">
            New plan
          </Link>
        </div>
        <ul className="mt-3 divide-y divide-rule rounded-lg border border-rule bg-surface">
          {plans.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div>
                <Link href={`/admin/plans?edit=${p.id}`} className="font-medium hover:text-accent">
                  {p.name}
                </Link>
                <p className="text-xs text-muted">
                  {p.slug} · {p.kind} · {p.dayCount} days · {p.enrolled} active · {p.published ? "published" : "draft"}
                </p>
              </div>
              <ActionButton
                action={deletePlan}
                input={{ id: p.id }}
                size="sm"
                variant="quiet"
                className="min-h-11 text-danger"
                confirm={`Delete “${p.name}”? ${p.enrolled} readers are enrolled; their enrollments end.`}
              >
                Delete
              </ActionButton>
            </li>
          ))}
        </ul>
      </section>
      <Card>
        <CardTitle>{editing ? `Edit · ${editing.plan.name}` : "New plan"}</CardTitle>
        <div className="mt-4">
          {editing || sp.new ? (
            <PlanEditor
              key={editing?.plan.id ?? "new"}
              draft={
                editing
                  ? {
                      id: editing.plan.id,
                      slug: editing.plan.slug,
                      name: editing.plan.name,
                      description: editing.plan.description,
                      published: editing.plan.published,
                      daysText: planDaysToText(editing.days),
                    }
                  : { slug: "", name: "", description: "", published: false, daysText: "" }
              }
            />
          ) : (
            <p className="text-sm text-muted">Choose a plan to edit, or create a new one.</p>
          )}
        </div>
      </Card>
    </div>
  );
}
