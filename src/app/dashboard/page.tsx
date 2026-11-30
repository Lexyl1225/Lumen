import type { Metadata } from "next";
import Link from "next/link";
import { DangerZone } from "@/components/dashboard/DangerZone";
import { OpenThreadButton } from "@/components/dashboard/OpenThreadButton";
import { ProgressBar } from "@/components/dashboard/ProgressBar";
import { SettingsForm } from "@/components/dashboard/SettingsForm";
import { Card, CardTitle } from "@/components/ui/card";
import { bookName } from "@/lib/canon";
import { readHref, verseLabel } from "@/lib/verse-id";
import { requirePageUser } from "@/server/auth";
import { getDashboard } from "@/server/progress/queries";

export const runtime = "nodejs";
export const metadata: Metadata = { title: "Dashboard · Lumen", robots: { index: false } };

const TESTAMENT_LABEL = { OT: "Old Testament", DC: "Deuterocanon", NT: "New Testament" } as const;

export default async function DashboardPage() {
  const user = await requirePageUser("/dashboard");
  const d = await getDashboard(user);
  const t = d.activeTranslation;

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 bottom-safe">
      <h1 className="font-serif text-3xl font-semibold">Your reading</h1>
      <p className="mt-1 text-muted">
        {user.name} · progress counted in {t.toUpperCase()} · {user.timezone}
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="sm:col-span-2">
          <CardTitle>Continue reading</CardTitle>
          {d.position ? (
            <Link
              href={`/read/${d.position.translationId}/${d.position.osis}/${d.position.chapter}?resume=1#v${d.position.verse}`}
              className="mt-2 block font-serif text-2xl font-semibold hover:text-accent"
            >
              {bookName(d.position.osis)} {d.position.chapter}:{d.position.verse}{" "}
              <span className="font-sans text-sm font-medium text-muted">{d.position.shortName}</span>
            </Link>
          ) : (
            <Link href="/read/kjv/Gen/1" className="mt-2 block font-semibold text-accent underline underline-offset-2">
              Start at Genesis 1
            </Link>
          )}
        </Card>
        <Card>
          <CardTitle>Streak</CardTitle>
          <p className="mt-2 font-serif text-4xl font-semibold tabular-nums" data-testid="streak">
            {d.streak}
          </p>
          <p className="text-sm text-muted">{d.streak === 1 ? "day" : "days"} in a row with a chapter read</p>
        </Card>
        <Card>
          <CardTitle>This week</CardTitle>
          <p className="mt-2 font-serif text-4xl font-semibold tabular-nums" data-testid="minutes">
            {d.minutesThisWeek}
          </p>
          <p className="text-sm text-muted">minutes reading (visible time, capped)</p>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle>Reading plan</CardTitle>
          {d.assignment ? (
            <div className="mt-2">
              <p className="font-semibold">{d.assignment.planName}</p>
              {d.assignment.finished ? (
                <p className="mt-1 text-muted">Plan finished — {d.assignment.completedDays} of {d.assignment.dayCount} days completed.</p>
              ) : (
                <>
                  <p className="text-sm text-muted">
                    Day {d.assignment.day} of {d.assignment.dayCount} · {d.assignment.completedDays} days completed
                  </p>
                  <ul className="mt-2 flex flex-col gap-1">
                    {d.assignment.readings.map((r) => (
                      <li key={`${r.osis}${r.chapterStart}`} className="flex items-center gap-2">
                        <Link href={readHref(t, r.osis, r.chapterStart)} className="font-serif text-lg font-semibold hover:text-accent">
                          {bookName(r.osis)} {r.chapterStart}
                          {r.chapterEnd !== r.chapterStart ? `–${r.chapterEnd}` : ""}
                        </Link>
                        {r.done ? <span className="text-sm text-success">Read</span> : null}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <Link href="/dashboard/plans" className="mt-3 inline-block text-sm text-muted underline underline-offset-2">
                Manage plan
              </Link>
            </div>
          ) : (
            <p className="mt-2 text-muted">
              No active plan.{" "}
              <Link href="/dashboard/plans" className="font-semibold text-accent underline underline-offset-2">
                Choose one
              </Link>
            </p>
          )}
        </Card>

        <Card>
          <CardTitle>Progress ({t.toUpperCase()})</CardTitle>
          <div className="mt-3 flex flex-col gap-3">
            {d.testaments.map((x) => (
              <ProgressBar key={x.testament} label={TESTAMENT_LABEL[x.testament]} value={x.read} max={x.total} />
            ))}
          </div>
          <details className="mt-4">
            <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">By book</summary>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {d.bookProgress.map((b) => (
                <ProgressBar key={b.osis} label={b.name} value={b.read} max={b.total} />
              ))}
            </div>
          </details>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardTitle>Recent highlights</CardTitle>
          {d.recentHighlights.length ? (
            <ul className="mt-2 flex flex-col gap-3">
              {d.recentHighlights.map((h) => (
                <li key={h.id}>
                  <Link href={readHref(h.translationId, h.osis, h.chapter, h.number)} className="text-sm font-semibold text-accent">
                    {verseLabel(h.osis, h.chapter, h.number)}
                  </Link>
                  <p className="line-clamp-2 font-serif" style={{ background: `var(--hl-${h.color})` }}>
                    {h.text}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">Select a verse and choose Highlight.</p>
          )}
        </Card>
        <Card>
          <CardTitle>Recent notes</CardTitle>
          {d.recentNotes.length ? (
            <ul className="mt-2 flex flex-col gap-3">
              {d.recentNotes.map((n) => (
                <li key={n.id}>
                  <Link href={readHref(n.translationId, n.osis, n.chapter, n.verseStart, n.verseEnd)} className="text-sm font-semibold text-accent">
                    {verseLabel(n.osis, n.chapter, n.verseStart, n.verseEnd)}
                  </Link>
                  <p className="line-clamp-2 text-sm">{n.body}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">Your private notes will appear here.</p>
          )}
          <Link href="/dashboard/notes" className="mt-3 inline-block text-sm text-muted underline underline-offset-2">
            All notes
          </Link>
        </Card>
        <Card>
          <CardTitle>Bookmarks</CardTitle>
          {d.recentBookmarks.length ? (
            <ul className="mt-2 flex flex-col gap-3">
              {d.recentBookmarks.map((b) => (
                <li key={b.id}>
                  <Link href={readHref(b.translationId, b.osis, b.chapter, b.number)} className="text-sm font-semibold text-accent">
                    {b.label ? `${b.label} · ` : ""}
                    {verseLabel(b.osis, b.chapter, b.number)}
                  </Link>
                  <p className="line-clamp-2 font-serif text-sm">{b.text}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">Bookmark a verse from the reader toolbar.</p>
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <CardTitle>Recent conversations</CardTitle>
        {d.recentThreads.length ? (
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {d.recentThreads.map((th) => (
              <li key={th.id} className="flex flex-col">
                <OpenThreadButton id={th.id} title={th.title} />
                <span className="text-xs text-muted">{th.updatedAt.toLocaleDateString("en", { timeZone: user.timezone })}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted">Conversations with Ask Lumen are saved here.</p>
        )}
        <Link href="/dashboard/history" className="mt-3 inline-block text-sm text-muted underline underline-offset-2">
          All history
        </Link>
      </Card>

      <Card className="mt-4" id="settings">
        <CardTitle>Settings</CardTitle>
        <div className="mt-3">
          <SettingsForm tradition={user.tradition} timezone={user.timezone} />
        </div>
      </Card>

      <Card className="mt-4">
        <CardTitle>Your data</CardTitle>
        <p className="mt-2 text-sm text-muted">Notes, highlights, and conversations are private. Download everything, or delete your account.</p>
        <div className="mt-3">
          <DangerZone />
        </div>
      </Card>
    </main>
  );
}
