/**
 * Idempotent upsert of the vendored corpus from data/bible/<slug>.
 *
 *   npm run bible:import             # every allowed slug present on disk
 *   npm run bible:import -- kjv dra  # a subset
 *   npm run bible:import -- --batch=1000
 *
 * Re-running is safe: rows are upserted by verse id, and a verse keeps its
 * embedding unless its text changed. The license in metadata.json is checked
 * again here; the import script is the only ingest path.
 */
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import { book, translation, verse } from "../src/db/schema";
import { BOOK_BY_OSIS } from "../src/lib/canon";
import { verseId } from "../src/lib/verse-id";
import { connect } from "./lib/db";
import { ALLOWED_SLUGS, CANON_BY_SLUG, assertImportable, type DatasetMetadata } from "./lib/license";

interface DatasetVerse { number: number; text: string }
interface DatasetChapter { chapter: number; verses: DatasetVerse[] }
interface DatasetBook { book: string; bookId: number; englishName: string; testament: "OT" | "NT"; chapters: DatasetChapter[] }
interface DatasetBible { version: string; name: string; language: string; license: string; books: DatasetBook[] }

const DATA_DIR = path.resolve(process.cwd(), "data", "bible");

function arg(name: string): string | undefined {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit?.split("=")[1];
}

async function importSlug(slug: string, batchSize: number, ctx: ReturnType<typeof connect>) {
  const { db } = ctx;
  const dir = path.join(DATA_DIR, slug);
  const metadata = JSON.parse(await readFile(path.join(dir, "metadata.json"), "utf8")) as DatasetMetadata;
  assertImportable(slug, metadata);
  const bible = JSON.parse(await readFile(path.join(dir, `${slug}.json`), "utf8")) as DatasetBible;
  if (bible.version !== slug || bible.license !== metadata.license) {
    throw new Error(`${slug}: bible file does not match its metadata.json`);
  }

  const canon = CANON_BY_SLUG[slug];
  const sourceUrl = metadata.sourceUrl ?? `https://github.com/midvash/bible-data/tree/main/versions/${metadata.language}/${slug}`;

  await db
    .insert(translation)
    .values({
      slug,
      shortName: metadata.shortName,
      name: metadata.name,
      language: metadata.language,
      license: metadata.license,
      licenseNote: metadata.licenseNote ?? null,
      year: metadata.year,
      sourceUrl,
      canon,
    })
    .onConflictDoUpdate({
      target: translation.slug,
      set: {
        shortName: metadata.shortName,
        name: metadata.name,
        license: metadata.license,
        licenseNote: metadata.licenseNote ?? null,
        year: metadata.year,
        sourceUrl,
        canon,
      },
    });

  let total = 0;
  for (const [index, b] of bible.books.entries()) {
    const known = BOOK_BY_OSIS[b.book];
    if (!known) throw new Error(`${slug}: unknown OSIS id "${b.book}"`);
    const testament = known.testament === "DC" ? "DC" : b.testament;
    const verseCounts = b.chapters.map((c) => c.verses.reduce((max, v) => Math.max(max, v.number), 0));

    const [row] = await db
      .insert(book)
      .values({
        translationId: slug,
        osis: b.book,
        name: b.englishName || known.name,
        testament,
        position: index + 1,
        chapterCount: b.chapters.length,
        verseCounts,
      })
      .onConflictDoUpdate({
        target: [book.translationId, book.osis],
        set: { name: b.englishName || known.name, testament, position: index + 1, chapterCount: b.chapters.length, verseCounts },
      })
      .returning({ id: book.id });

    const rows = b.chapters.flatMap((c) =>
      c.verses
        .filter((v) => v.text.trim().length > 0)
        .map((v) => ({
          id: verseId(slug, b.book, c.chapter, v.number),
          translationId: slug,
          bookId: row.id,
          osis: b.book,
          chapter: c.chapter,
          number: v.number,
          text: v.text.normalize("NFC").trim(),
        })),
    );

    for (let i = 0; i < rows.length; i += batchSize) {
      const chunk = rows.slice(i, i + batchSize);
      await db
        .insert(verse)
        .values(chunk)
        .onConflictDoUpdate({
          target: verse.id,
          set: {
            text: sql`excluded.text`,
            bookId: sql`excluded.book_id`,
            // Keep the embedding only when the text is unchanged.
            embedding: sql`case when ${verse.text} = excluded.text then ${verse.embedding} else null end`,
            embeddingModel: sql`case when ${verse.text} = excluded.text then ${verse.embeddingModel} else null end`,
          },
        });
    }
    total += rows.length;
    process.stdout.write(`\r  ${slug}: ${b.book.padEnd(6)} ${String(total).padStart(6)} verses`);
  }

  await db.update(translation).set({ verseCount: total, importedAt: new Date() }).where(eq(translation.slug, slug));
  process.stdout.write(`\n✓ ${slug}: ${bible.books.length} books, ${total} verses (expected ${metadata.stats.verses})\n`);
}

async function main() {
  const requested = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const onDisk = await readdir(DATA_DIR).catch(() => [] as string[]);
  const slugs = requested.length ? requested : ALLOWED_SLUGS.filter((s) => onDisk.includes(s));
  if (!slugs.length) throw new Error("No corpus found in data/bible. Run `npm run bible:download` first.");
  const batchSize = Number(arg("batch") ?? 1000);

  const ctx = connect();
  try {
    for (const slug of slugs) await importSlug(slug, batchSize, ctx);
  } finally {
    await ctx.close();
  }
}

main().catch((err) => {
  console.error(`\n${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
