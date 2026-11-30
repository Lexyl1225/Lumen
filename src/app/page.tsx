import { ArrowRightIcon, SearchIcon } from "lucide-react";
import Link from "next/link";
import { ContinueLocal } from "@/components/site/ContinueLocal";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { bookName } from "@/lib/canon";
import { getSessionUser } from "@/server/auth";
import { getEnabledTranslations } from "@/server/bible/queries";
import { getActivePlanToday, getReadingPosition } from "@/server/progress/queries";

export const runtime = "nodejs";

const STARTS = [
  { label: "Genesis 1", href: "/read/kjv/Gen/1", note: "In the beginning" },
  { label: "Psalm 23", href: "/read/kjv/Ps/23", note: "The shepherd psalm" },
  { label: "John 1", href: "/read/kjv/John/1", note: "The Word" },
  { label: "Romans 8", href: "/read/kjv/Rom/8", note: "No condemnation" },
];

export default async function Home() {
  const user = await getSessionUser();
  const [translations, position, plan] = await Promise.all([
    getEnabledTranslations(),
    user ? getReadingPosition(user.id) : null,
    user ? getActivePlanToday(user) : null,
  ]);

  return (
    <main className="mx-auto max-w-5xl px-4 pb-24 pt-10 sm:pt-16">
      <section className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">A reading room, open all hours</p>
        <h1 className="mt-3 font-serif text-4xl font-semibold leading-[1.1] tracking-tight sm:text-6xl">
          Read slowly.
          <br />
          Ask carefully.
        </h1>
        <p className="mt-5 text-lg leading-relaxed text-ink-soft">
          The full text of four public-domain Bibles. Tap any verse to explain it — every answer quotes only the text on this
          site and cites the verses it used.
        </p>
      </section>

      <div className="mt-10 grid gap-4 md:grid-cols-2">
        <Card>
          <CardTitle>Continue reading</CardTitle>
          {position ? (
            <Link
              href={`/read/${position.translationId}/${position.osis}/${position.chapter}?resume=1#v${position.verse}`}
              className="mt-3 flex items-center justify-between gap-3 rounded-md py-2 font-serif text-2xl font-semibold hover:text-accent"
            >
              {bookName(position.osis)} {position.chapter}:{position.verse}
              <span className="font-sans text-sm font-medium text-muted">{position.shortName}</span>
            </Link>
          ) : user ? (
            <p className="mt-3 text-muted">Open any chapter and Lumen will remember your place.</p>
          ) : (
            <ContinueLocal />
          )}
        </Card>

        <Card>
          <CardTitle>Today’s reading</CardTitle>
          {plan && !plan.finished ? (
            <div className="mt-3">
              <p className="text-sm text-muted">
                {plan.planName} · Day {plan.day} of {plan.dayCount}
              </p>
              <ul className="mt-2 flex flex-col gap-1">
                {plan.readings.map((r) => (
                  <li key={`${r.osis}${r.chapterStart}`}>
                    <Link href={`/read/${position?.translationId ?? "kjv"}/${r.osis}/${r.chapterStart}`} className="font-serif text-xl font-semibold hover:text-accent">
                      {bookName(r.osis)} {r.chapterStart}
                      {r.chapterEnd !== r.chapterStart ? `–${r.chapterEnd}` : ""}
                    </Link>
                    {r.done ? <span className="ml-2 text-sm text-success">Read</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-3 text-muted">
              {user ? (
                <Link href="/dashboard/plans" className="font-semibold text-accent underline underline-offset-2">
                  Choose a reading plan
                </Link>
              ) : (
                <>
                  <Link href="/login?mode=signup" className="font-semibold text-accent underline underline-offset-2">
                    Create a free account
                  </Link>{" "}
                  to follow a reading plan and keep a streak.
                </>
              )}
            </p>
          )}
        </Card>
      </div>

      <form action="/search" method="get" role="search" className="mt-8 flex gap-2">
        <label htmlFor="home-q" className="sr-only">
          Search the Bible
        </label>
        <Input id="home-q" name="q" type="search" placeholder="Search words or a reference — “mercy”, “Jn 3:16”" className="h-12" />
        <Button type="submit" variant="primary" size="lg" aria-label="Search">
          <SearchIcon aria-hidden />
          <span className="hidden sm:inline">Search</span>
        </Button>
      </form>

      <section className="mt-12" aria-labelledby="start-heading">
        <h2 id="start-heading" className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
          Begin somewhere
        </h2>
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {STARTS.map((s) => (
            <li key={s.href}>
              <Link href={s.href} className="flex h-full flex-col rounded-lg border border-rule bg-surface p-4 hover:border-accent">
                <span className="font-serif text-lg font-semibold">{s.label}</span>
                <span className="text-sm text-muted">{s.note}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-12" aria-labelledby="tr-heading">
        <h2 id="tr-heading" className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
          Translations
        </h2>
        <ul className="mt-3 divide-y divide-rule rounded-lg border border-rule bg-surface">
          {translations.map((t) => (
            <li key={t.slug}>
              <Link href={`/read/${t.slug}`} className="flex min-h-11 items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2">
                <span>
                  <span className="font-semibold">{t.name}</span>{" "}
                  <span className="text-muted">
                    ({t.shortName}, {t.year})
                  </span>
                </span>
                <span className="flex items-center gap-2 text-sm text-muted">
                  {t.canon === "catholic" ? "Catholic" : "Protestant"} · Public domain
                  <ArrowRightIcon className="size-4" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
