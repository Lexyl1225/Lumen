import "server-only";
import { and, asc, count, eq, gte, inArray, isNotNull, lte, notInArray, sql } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db/client";
import { book, translation, verse } from "@/db/schema";
import type { ChapterMap } from "@/lib/reference-parser";

export type TranslationRow = typeof translation.$inferSelect;

export interface BookInfo {
  osis: string;
  name: string;
  testament: "OT" | "NT" | "DC";
  position: number;
  chapterCount: number;
  verseCounts: number[];
}

export interface VerseRow {
  id: string;
  translationId: string;
  osis: string;
  chapter: number;
  number: number;
  text: string;
}

const verseColumns = {
  id: verse.id,
  translationId: verse.translationId,
  osis: verse.osis,
  chapter: verse.chapter,
  number: verse.number,
  text: verse.text,
};

export const getEnabledTranslations = cache(async (): Promise<TranslationRow[]> => {
  return db.select().from(translation).where(eq(translation.enabled, true)).orderBy(asc(translation.slug));
});

/** An enabled translation, or null. Disabled translations are invisible to readers. */
export const getTranslation = cache(async (slug: string): Promise<TranslationRow | null> => {
  const [row] = await db
    .select()
    .from(translation)
    .where(and(eq(translation.slug, slug.toLowerCase()), eq(translation.enabled, true)));
  return row ?? null;
});

export const getBooks = cache(async (translationId: string): Promise<BookInfo[]> => {
  return db
    .select({
      osis: book.osis,
      name: book.name,
      testament: book.testament,
      position: book.position,
      chapterCount: book.chapterCount,
      verseCounts: book.verseCounts,
    })
    .from(book)
    .where(eq(book.translationId, translationId))
    .orderBy(asc(book.position));
});

/** Case-insensitive OSIS lookup within a translation ("john" → John). */
export async function findBook(translationId: string, osisParam: string): Promise<BookInfo | null> {
  const books = await getBooks(translationId);
  const lower = osisParam.toLowerCase();
  return books.find((b) => b.osis.toLowerCase() === lower) ?? null;
}

export const getChapterMap = cache(async (translationId: string): Promise<ChapterMap> => {
  const books = await getBooks(translationId);
  return Object.fromEntries(books.map((b) => [b.osis, b.verseCounts]));
});

export async function getChapterVerses(translationId: string, osis: string, chapter: number): Promise<VerseRow[]> {
  return db
    .select(verseColumns)
    .from(verse)
    .where(and(eq(verse.translationId, translationId), eq(verse.osis, osis), eq(verse.chapter, chapter)))
    .orderBy(asc(verse.number));
}

export async function getVerseRange(
  translationId: string,
  osis: string,
  chapter: number,
  start: number,
  end: number,
): Promise<VerseRow[]> {
  return db
    .select(verseColumns)
    .from(verse)
    .where(
      and(
        eq(verse.translationId, translationId),
        eq(verse.osis, osis),
        eq(verse.chapter, chapter),
        gte(verse.number, start),
        lte(verse.number, end),
      ),
    )
    .orderBy(asc(verse.number));
}

export async function getVersesByIds(ids: string[]): Promise<VerseRow[]> {
  if (!ids.length) return [];
  return db.select(verseColumns).from(verse).where(inArray(verse.id, ids));
}

export interface SearchHit extends VerseRow {
  /** Verse text split into plain and matched segments. Never HTML. */
  segments: Array<{ text: string; match: boolean }>;
  rank: number;
}

const SEL_START = "⟦"; // ⟦
const SEL_END = "⟧"; // ⟧

function toSegments(headline: string): Array<{ text: string; match: boolean }> {
  const out: Array<{ text: string; match: boolean }> = [];
  const re = new RegExp(`${SEL_START}(.*?)${SEL_END}`, "g");
  let last = 0;
  for (const m of headline.matchAll(re)) {
    if (m.index! > last) out.push({ text: headline.slice(last, m.index), match: false });
    out.push({ text: m[1], match: true });
    last = m.index! + m[0].length;
  }
  if (last < headline.length) out.push({ text: headline.slice(last), match: false });
  return out;
}

export async function searchVerses(params: {
  q: string;
  translationId: string;
  testament?: "OT" | "NT" | "DC";
  osis?: string;
  limit?: number;
  offset?: number;
}): Promise<{ total: number; hits: SearchHit[] }> {
  const query = sql`websearch_to_tsquery('english', ${params.q})`;
  const filters = [
    eq(verse.translationId, params.translationId),
    sql`${verse.tsv} @@ ${query}`,
    params.osis ? eq(verse.osis, params.osis) : undefined,
    params.testament ? eq(book.testament, params.testament) : undefined,
  ].filter(Boolean);

  const where = and(...filters);
  const [{ total }] = await db
    .select({ total: count() })
    .from(verse)
    .innerJoin(book, eq(book.id, verse.bookId))
    .where(where);

  const rows = await db
    .select({
      ...verseColumns,
      rank: sql<number>`ts_rank(${verse.tsv}, ${query})`,
      headline: sql<string>`ts_headline('english', ${verse.text}, ${query}, ${`StartSel=${SEL_START}, StopSel=${SEL_END}, HighlightAll=true`})`,
    })
    .from(verse)
    .innerJoin(book, eq(book.id, verse.bookId))
    .where(where)
    .orderBy(sql`ts_rank(${verse.tsv}, ${query}) desc`, asc(book.position), asc(verse.chapter), asc(verse.number))
    .limit(params.limit ?? 30)
    .offset(params.offset ?? 0);

  return {
    total,
    hits: rows.map(({ headline, ...r }) => ({ ...r, segments: toSegments(headline) })),
  };
}

/**
 * Full-text match on ANY of the question's content words (websearch syntax
 * would AND them, which rarely matches a natural-language question).
 */
export async function searchAnyTerms(
  text: string,
  opts: { translationId: string; limit: number; excludeOsisChapter?: { osis: string; chapter: number } },
): Promise<VerseRow[]> {
  const words = [...new Set(text.toLowerCase().match(/[a-z]{3,}/g) ?? [])].slice(0, 16);
  if (!words.length) return [];
  const query = sql`to_tsquery('english', ${words.join(" | ")})`;
  return db
    .select(verseColumns)
    .from(verse)
    .where(
      and(
        eq(verse.translationId, opts.translationId),
        sql`${verse.tsv} @@ ${query}`,
        opts.excludeOsisChapter
          ? sql`not (${verse.osis} = ${opts.excludeOsisChapter.osis} and ${verse.chapter} = ${opts.excludeOsisChapter.chapter})`
          : undefined,
      ),
    )
    .orderBy(sql`ts_rank_cd(${verse.tsv}, ${query}) desc`)
    .limit(opts.limit);
}

/** Nearest verses by cosine distance, restricted to one translation (and so to its canon). */
export async function vectorNeighbors(
  embedding: number[],
  opts: { translationId: string; limit: number; excludeOsisChapter?: { osis: string; chapter: number }; excludeIds?: string[] },
): Promise<Array<VerseRow & { distance: number }>> {
  const vec = JSON.stringify(embedding);
  const filters = [
    eq(verse.translationId, opts.translationId),
    isNotNull(verse.embedding),
    opts.excludeOsisChapter
      ? sql`not (${verse.osis} = ${opts.excludeOsisChapter.osis} and ${verse.chapter} = ${opts.excludeOsisChapter.chapter})`
      : undefined,
    opts.excludeIds?.length ? notInArray(verse.id, opts.excludeIds) : undefined,
  ].filter(Boolean);
  return db
    .select({ ...verseColumns, distance: sql<number>`${verse.embedding} <=> ${vec}::vector` })
    .from(verse)
    .where(and(...filters))
    .orderBy(sql`${verse.embedding} <=> ${vec}::vector`)
    .limit(opts.limit);
}

/** The stored embedding of a verse (for cross-references without an API call). */
export async function getStoredEmbedding(id: string): Promise<number[] | null> {
  const [row] = await db.select({ embedding: verse.embedding }).from(verse).where(eq(verse.id, id));
  return row?.embedding ?? null;
}

export const hasEmbeddings = cache(async (translationId: string): Promise<boolean> => {
  const [row] = await db
    .select({ id: verse.id })
    .from(verse)
    .where(and(eq(verse.translationId, translationId), isNotNull(verse.embedding)))
    .limit(1);
  return Boolean(row);
});
