import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/ui/action-button";
import { Card, CardTitle } from "@/components/ui/card";
import { bookName } from "@/lib/canon";
import { readHref } from "@/lib/verse-id";
import { requirePageUser } from "@/server/auth";
import { enrollInPlan, leavePlan } from "@/server/progress/actions";
import { getActivePlanToday, getPublishedPlans, getReadingPosition } from "@/server/progress/queries";

export const runtime = "nodejs";
export const metadata: Metadata = { title: "Reading plans · Lumen", robots: { index: false } };

export default async function PlansPage() {
  const user = await requirePageUser("/dashboard/plans");
  const [plans, active, position] = await Promise.all([getPublishedPlans(), getActivePlanToday(user), getReadingPosition(user.id)]);
  const t = position?.translationId ?? "kjv";

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 bottom-safe">
      <h1 className="font-serif text-3xl font-semibold">Reading plans</h1>
      <p className="mt-2 text-muted">
        One plan at a time. Each calendar day has its own reading; a missed day stays missed, and tomorrow simply brings the next
        day — no starting over.
      </p>

      {active ? (
        <Card className="mt-6 border-accent">
          <CardTitle>Active plan</CardTitle>
          <p className="mt-2 font-serif text-2xl font-semibold">{active.planName}</p>
          <p className="text-sm text-muted">
            Started {active.startedOn} · {active.completedDays} of {active.dayCount} days completed
          </p>
          {active.finished ? (
            <p className="mt-3">This plan’s calendar has ended. Choose another plan below whenever you are ready.</p>
          ) : (
            <>
              <h2 className="mt-4 text-sm font-semibold">
                Today · Day {active.day} of {active.dayCount}
              </h2>
              <ul className="mt-2 flex flex-col gap-1">
                {active.readings.map((r) => (
                  <li key={`${r.osis}${r.chapterStart}`} className="flex flex-wrap items-center gap-x-3">
                    <span className="font-serif text-lg font-semibold">
                      {bookName(r.osis)} {r.chapterStart}
                      {r.chapterEnd !== r.chapterStart ? `–${r.chapterEnd}` : ""}
                    </span>
                    {Array.from({ length: r.chapterEnd - r.chapterStart + 1 }, (_, i) => r.chapterStart + i).map((ch) => (
                      <Link key={ch} href={readHref(t, r.osis, ch)} className="min-h-11 py-2 text-sm text-accent underline underline-offset-2">
                        Read {bookName(r.osis)} {ch}
                      </Link>
                    ))}
                    {r.done ? <span className="text-sm text-success">Read</span> : null}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted">A day counts as done when you mark each of its chapters read.</p>
            </>
          )}
          <div className="mt-4">
            <ActionButton action={leavePlan} input={{}} variant="quiet" size="sm" confirm="Leave this plan? Your read chapters stay recorded.">
              Leave plan
            </ActionButton>
          </div>
        </Card>
      ) : null}

      <ul className="mt-6 flex flex-col gap-4">
        {plans.map((p) => (
          <li key={p.id}>
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="max-w-md">
                  <h2 className="font-serif text-xl font-semibold">{p.name}</h2>
                  <p className="mt-1 text-sm text-ink-soft">{p.description}</p>
                  <p className="mt-1 text-xs text-muted">{p.dayCount} days</p>
                </div>
                {active?.planId === p.id ? (
                  <span className="rounded-full bg-accent-wash px-3 py-1 text-sm font-semibold text-accent">Active</span>
                ) : (
                  <ActionButton
                    action={enrollInPlan}
                    input={{ planId: p.id }}
                    variant="primary"
                    size="sm"
                    className="min-h-11"
                    confirm={active ? `Switch to “${p.name}”? Day 1 starts today.` : undefined}
                  >
                    Start today
                  </ActionButton>
                )}
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </main>
  );
}
