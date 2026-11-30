import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { formatRef, parseReference } from "@/lib/reference-parser";
import { readHref, verseLabel } from "@/lib/verse-id";
import { getSessionUser } from "@/server/auth";
import { semanticSearch } from "@/server/ai/semantic";
import { getBooks, getChapterMap, getEnabledTranslations, getTranslation, searchVerses } from "@/server/bible/queries";

export const runtime = "nodejs";

const PAGE_SIZE = 30;

type Search = { q?: string; t?: string; testament?: string; book?: string; page?: string };

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const q = (await searchParams).q?.trim();
  return { title: q ? `“${q}” · Search · Lumen` : "Search the Bible · Lumen", robots: q ? { index: false } : undefined };
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 200);
  const translations = await getEnabledTranslations();
  const t = (sp.t && (await getTranslation(sp.t))) || translations.find((x) => x.slug === "kjv") || translations[0];
  const books = await getBooks(t.slug);
  const testament = sp.testament === "OT" || sp.testament === "NT" || sp.testament === "DC" ? sp.testament : undefined;
  const osis = books.find((b) => b.osis === sp.book)?.osis;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  const ref = q ? parseReference(q, { chapterMap: await getChapterMap(t.slug) }) : null;
  const jump = ref?.ok && ref.refs.length === 1 ? ref.refs[0] : null;
  const results = q ? await searchVerses({ q, translationId: t.slug, testament, osis, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }) : null;
  const user = q ? await getSessionUser() : null;

  const pageHref = (p: number) => {
    const params = new URLSearchParams({ q, t: t.slug });
    if (testament) params.set("testament", testament);
    if (osis) params.set("book", osis);
    if (p > 1) params.set("page", String(p));
    return `/search?${params}`;
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 bottom-safe">
      <h1 className="font-serif text-3xl font-semibold">Search</h1>
      <form action="/search" method="get" className="mt-6 grid gap-3 sm:grid-cols-6" role="search">
        <div className="flex flex-col gap-1.5 sm:col-span-6">
          <Label htmlFor="q">Words or a reference</Label>
          <Input id="q" name="q" type="search" defaultValue={q} placeholder="love your enemies, or John 3:16" autoComplete="off" />
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="t">Translation</Label>
          <Select id="t" name="t" defaultValue={t.slug}>
            {translations.map((x) => (
              <option key={x.slug} value={x.slug}>
                {x.shortName} — {x.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="testament">Testament</Label>
          <Select id="testament" name="testament" defaultValue={testament ?? ""}>
            <option value="">All</option>
            <option value="OT">Old Testament</option>
            {books.some((b) => b.testament === "DC") ? <option value="DC">Deuterocanon</option> : null}
            <option value="NT">New Testament</option>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="book">Book</Label>
          <Select id="book" name="book" defaultValue={osis ?? ""}>
            <option value="">All books</option>
            {books.map((b) => (
              <option key={b.osis} value={b.osis}>
                {b.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="sm:col-span-6">
          <Button type="submit" variant="primary">
            Search
          </Button>
        </div>
      </form>

      {jump ? (
        <Link
          href={readHref(t.slug, jump.osis, jump.chapter, jump.verseStart, jump.chapterEnd === jump.chapter ? jump.verseEnd : null)}
          className="mt-8 flex min-h-11 items-center justify-between rounded-lg border border-accent bg-accent-wash px-4 py-3 font-semibold text-accent"
        >
          Go to {formatRef(jump)} ({t.shortName}) <span aria-hidden>→</span>
        </Link>
      ) : null}

      {results ? (
        <section aria-labelledby="fts-heading" className="mt-8">
          <h2 id="fts-heading" className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
            Text matches · {results.total.toLocaleString()} verse{results.total === 1 ? "" : "s"} in {t.shortName}
          </h2>
          {results.hits.length === 0 ? (
            <p className="mt-4 text-muted">No verses contain those words. Try fewer or simpler words.</p>
          ) : (
            <ol className="mt-3 flex flex-col divide-y divide-rule">
              {results.hits.map((h) => (
                <li key={h.id} className="py-3">
                  <Link href={readHref(t.slug, h.osis, h.chapter, h.number)} className="font-semibold text-accent hover:underline">
                    {verseLabel(h.osis, h.chapter, h.number)}
                  </Link>
                  <p className="mt-1 font-serif text-[1.05rem] leading-relaxed">
                    {h.segments.map((s, i) =>
                      s.match ? (
                        <mark key={i} className="rounded-sm bg-accent-wash px-0.5 text-ink">
                          {s.text}
                        </mark>
                      ) : (
                        <span key={i}>{s.text}</span>
                      ),
                    )}
                  </p>
                </li>
              ))}
            </ol>
          )}
          {results.total > PAGE_SIZE ? (
            <nav aria-label="Result pages" className="mt-4 flex items-center justify-between">
              {page > 1 ? <Link className="min-h-11 py-3 text-sm underline" href={pageHref(page - 1)}>← Previous</Link> : <span />}
              <span className="text-sm text-muted">
                Page {page} of {Math.ceil(results.total / PAGE_SIZE)}
              </span>
              {page * PAGE_SIZE < results.total ? <Link className="min-h-11 py-3 text-sm underline" href={pageHref(page + 1)}>Next →</Link> : <span />}
            </nav>
          ) : null}
        </section>
      ) : (
        <p className="mt-8 text-muted">Search every verse of the {t.name}. Your notes, highlights, and conversations are private and never appear here.</p>
      )}

      {q && page === 1 ? (
        <Suspense fallback={<p className="mt-10 text-sm text-muted">Looking for related passages…</p>}>
          <SemanticGroup q={q} translationId={t.slug} shortName={t.shortName} testament={testament} osis={osis} userId={user?.id ?? null} />
        </Suspense>
      ) : null}
    </main>
  );
}

async function SemanticGroup(props: {
  q: string;
  translationId: string;
  shortName: string;
  testament?: "OT" | "NT" | "DC";
  osis?: string;
  userId: string | null;
}) {
  const result = await semanticSearch(props);
  return (
    <section aria-labelledby="semantic-heading" className="mt-10">
      <h2 id="semantic-heading" className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
        Related by meaning · {props.shortName}
      </h2>
      {result.status === "unavailable" ? (
        <p className="mt-3 text-sm text-muted">{result.reason}</p>
      ) : result.hits.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No related passages found.</p>
      ) : (
        <ol className="mt-3 flex flex-col divide-y divide-rule">
          {result.hits.map((h) => (
            <li key={h.id} className="py-3">
              <Link href={readHref(props.translationId, h.osis, h.chapter, h.number)} className="font-semibold text-accent hover:underline">
                {verseLabel(h.osis, h.chapter, h.number)}
              </Link>
              <p className="mt-1 font-serif text-[1.05rem] leading-relaxed">{h.text}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
