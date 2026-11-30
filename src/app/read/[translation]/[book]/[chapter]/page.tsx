import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { BookDrawer } from "@/components/reader/BookDrawer";
import { ChapterSelection } from "@/components/reader/ChapterSelection";
import { ChapterView } from "@/components/reader/ChapterView";
import { MarkReadButton } from "@/components/reader/MarkReadButton";
import { ReaderChrome } from "@/components/reader/ReaderChrome";
import { ReadingTracker } from "@/components/reader/ReadingTracker";
import { TranslationSwitcher } from "@/components/reader/TranslationSwitcher";
import { isDeuterocanonical } from "@/lib/canon";
import { readHref, verseLabel } from "@/lib/verse-id";
import { aiEnabled } from "@/server/ai/client";
import { getSessionUser } from "@/server/auth";
import { adjacentChapters, groupBooks } from "@/server/bible/canon";
import { findBook, getBooks, getChapterVerses, getEnabledTranslations, getTranslation } from "@/server/bible/queries";
import { renderNoteMarkdown } from "@/server/markdown";
import { getChapterUserData, getReadingPosition } from "@/server/progress/queries";

export const runtime = "nodejs";

type Params = { translation: string; book: string; chapter: string };
type Search = { parallel?: string; resume?: string };

async function resolve(params: Params) {
  const t = await getTranslation(params.translation);
  if (!t) return null;
  const book = await findBook(t.slug, params.book);
  const chapter = Number(params.chapter);
  if (!book || !Number.isInteger(chapter) || chapter < 1 || chapter > book.chapterCount) return { t, book: null, chapter };
  return { t, book, chapter };
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const p = await params;
  const r = await resolve(p);
  if (!r?.book) return { title: "Not found · Lumen" };
  const verses = await getChapterVerses(r.t.slug, r.book.osis, r.chapter);
  const title = `${r.book.name} ${r.chapter} · ${r.t.shortName} · Lumen`;
  const description = verses[0] ? `${verses[0].text.slice(0, 150)}${verses[0].text.length > 150 ? "…" : ""}` : undefined;
  const canonical = `/read/${r.t.slug}/${r.book.osis}/${r.chapter}`;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: "article" },
  };
}

export default async function ChapterPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<Search> }) {
  const p = await params;
  const sp = await searchParams;
  const r = await resolve(p);
  if (!r?.book) notFound();
  const { t, book, chapter } = r;

  // Canonical casing for shareable, indexable deep links (/read/kjv/john/3 → /read/kjv/John/3).
  if (p.book !== book.osis || p.translation !== t.slug || p.chapter !== String(chapter)) {
    const q = sp.parallel ? `?parallel=${encodeURIComponent(sp.parallel)}` : "";
    permanentRedirect(`/read/${t.slug}/${book.osis}/${chapter}${q}`);
  }

  const [verses, books, adjacent, translations, user] = await Promise.all([
    getChapterVerses(t.slug, book.osis, chapter),
    getBooks(t.slug),
    adjacentChapters(t.slug, book.osis, chapter),
    getEnabledTranslations(),
    getSessionUser(),
  ]);

  const parallelT = sp.parallel && sp.parallel !== t.slug ? translations.find((x) => x.slug === sp.parallel) ?? null : null;
  const parallelBook = parallelT ? await findBook(parallelT.slug, book.osis) : null;
  const parallelVerses = parallelT && parallelBook ? await getChapterVerses(parallelT.slug, book.osis, chapter) : [];
  const psalmNote =
    parallelT && book.osis === "Ps" && (t.slug === "dra") !== (parallelT.slug === "dra")
      ? "The Douay-Rheims follows the Vulgate numbering of the Psalms, so most psalms are numbered one lower than in the other translations. Verses are aligned by number, as printed."
      : undefined;

  const [userData, position] = user
    ? await Promise.all([getChapterUserData(user.id, user.timezone, t.slug, book.osis, chapter), sp.resume ? getReadingPosition(user.id) : null])
    : [null, null];
  const restoreScroll =
    position && position.translationId === t.slug && position.osis === book.osis && position.chapter === chapter ? position.scroll : null;

  const noteVerses = new Set<number>();
  for (const n of userData?.notes ?? []) for (let v = n.verseStart; v <= n.verseEnd; v++) noteVerses.add(v);

  const label = `${book.name} ${chapter}`;
  const path = readHref(t.slug, book.osis, chapter);
  const deutero = isDeuterocanonical(book.osis, chapter);
  const lastReadLabel = userData?.lastReadAt
    ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: user!.timezone }).format(userData.lastReadAt)
    : null;

  return (
    <main className="reading-shell bottom-safe">
      <div className="mx-auto px-4 pt-4" style={{ maxWidth: parallelT ? "72rem" : "calc(var(--reader-measure) + 2rem)" }}>
        <div className="flex flex-wrap items-center gap-2">
          <BookDrawer
            groups={groupBooks(books)}
            translation={t.slug}
            translationName={t.shortName}
            currentOsis={book.osis}
            currentChapter={chapter}
          />
          <TranslationSwitcher
            translations={translations.map((x) => ({ slug: x.slug, shortName: x.shortName, name: x.name }))}
            current={t.slug}
            parallel={parallelT?.slug ?? null}
            osis={book.osis}
            chapter={chapter}
          />
          <div className="ml-auto">
            <ReaderChrome signedIn={Boolean(user)} serverPrefs={user?.prefs ?? null} />
          </div>
        </div>

        <header className="mb-6 mt-8 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">
            {t.name}
            {deutero ? " · Deuterocanonical" : ""}
          </p>
          <h1 className="mt-2 font-serif text-4xl font-semibold tracking-tight sm:text-5xl">{label}</h1>
        </header>

        <article aria-label={`${label}, ${t.shortName}`} lang={t.language}>
          <ChapterSelection
            translation={t.slug}
            translationName={t.shortName}
            osis={book.osis}
            chapter={chapter}
            signedIn={Boolean(user)}
            aiEnabled={aiEnabled()}
          >
            <ChapterView
              verses={verses}
              marks={
                userData
                  ? { highlights: userData.highlights, bookmarks: userData.bookmarks, noteVerses: [...noteVerses] }
                  : null
              }
              parallel={
                parallelT
                  ? { shortName: parallelT.shortName, primaryShortName: t.shortName, verses: parallelVerses, note: psalmNote }
                  : null
              }
            />
          </ChapterSelection>
        </article>

        {userData?.notes.length ? (
          <section aria-labelledby="notes-heading" className="mt-10 rounded-lg border border-rule bg-surface p-5">
            <h2 id="notes-heading" className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
              Your notes on {label}
            </h2>
            <ul className="mt-3 flex flex-col gap-4">
              {userData.notes.map((n) => (
                <li key={n.id}>
                  <a href={`#v${n.verseStart}`} className="text-sm font-semibold text-accent">
                    {verseLabel(n.osis, n.chapter, n.verseStart, n.verseEnd)}
                  </a>
                  <div className="prose-lumen mt-1 text-[0.95rem]" dangerouslySetInnerHTML={{ __html: renderNoteMarkdown(n.body) }} />
                </li>
              ))}
            </ul>
            <Link href="/dashboard/notes" className="mt-4 inline-block text-sm text-muted underline underline-offset-2">
              Edit notes
            </Link>
          </section>
        ) : null}

        <div className="mt-10 flex justify-center">
          <MarkReadButton
            signedIn={Boolean(user)}
            translation={t.slug}
            osis={book.osis}
            chapter={chapter}
            label={label}
            readToday={userData?.readToday ?? false}
            lastReadLabel={lastReadLabel}
            loginHref={`/login?next=${encodeURIComponent(path)}`}
          />
        </div>

        <nav aria-label="Chapter navigation" className="mt-8 flex items-stretch justify-between gap-3">
          {adjacent.prev ? (
            <Link
              href={readHref(t.slug, adjacent.prev.osis, adjacent.prev.chapter)}
              rel="prev"
              className="inline-flex min-h-11 items-center gap-1 rounded-md border border-rule bg-surface px-3 text-sm hover:bg-surface-2"
            >
              <ChevronLeftIcon className="size-4" aria-hidden />
              <span className="sr-only">Previous chapter: </span>
              {adjacent.prev.name} {adjacent.prev.chapter}
            </Link>
          ) : (
            <span />
          )}
          {adjacent.next ? (
            <Link
              href={readHref(t.slug, adjacent.next.osis, adjacent.next.chapter)}
              rel="next"
              className="inline-flex min-h-11 items-center gap-1 rounded-md border border-rule bg-surface px-3 text-sm hover:bg-surface-2"
            >
              <span className="sr-only">Next chapter: </span>
              {adjacent.next.name} {adjacent.next.chapter}
              <ChevronRightIcon className="size-4" aria-hidden />
            </Link>
          ) : (
            <span />
          )}
        </nav>

        <footer className="mt-10 border-t border-rule pt-4 text-xs leading-relaxed text-muted">
          <p>
            {t.name} ({t.shortName}), {t.year}. License: {t.license === "public-domain" ? "Public domain" : t.license}
            {t.licenseNote ? ` — ${t.licenseNote}` : ""}{" "}
            Source:{" "}
            <a href={t.sourceUrl} className="underline underline-offset-2" rel="noopener noreferrer">
              {t.sourceUrl.replace(/^https?:\/\//, "")}
            </a>
            .
          </p>
          {parallelT ? (
            <p className="mt-1">
              Parallel: {parallelT.name} ({parallelT.shortName}), {parallelT.year}. License:{" "}
              {parallelT.license === "public-domain" ? "Public domain" : parallelT.license}. Source:{" "}
              <a href={parallelT.sourceUrl} className="underline underline-offset-2" rel="noopener noreferrer">
                {parallelT.sourceUrl.replace(/^https?:\/\//, "")}
              </a>
              .
            </p>
          ) : null}
        </footer>
      </div>

      <ReadingTracker
        key={path}
        translation={t.slug}
        osis={book.osis}
        chapter={chapter}
        signedIn={Boolean(user)}
        restoreScroll={restoreScroll}
      />
    </main>
  );
}
