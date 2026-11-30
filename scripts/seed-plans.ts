/**
 * Seeds the app's three reading plans. Idempotent: plans are upserted by slug
 * and their days rebuilt. Editors can add more plans in /admin/plans.
 *
 *   npm run plans:seed
 */
import { eq } from "drizzle-orm";
import { plan, planDay } from "../src/db/schema";
import { BOOK_BY_OSIS, PROTESTANT_CANON } from "../src/lib/canon";
import { connect } from "./lib/db";

interface ChapterRef {
  osis: string;
  chapter: number;
}

const DAYS = 365;

function chaptersOf(books: string[]): ChapterRef[] {
  return books.flatMap((osis) => {
    const b = BOOK_BY_OSIS[osis];
    if (!b) throw new Error(`unknown book ${osis}`);
    return Array.from({ length: b.chapters }, (_, i) => ({ osis, chapter: i + 1 }));
  });
}

/** Splits a chapter sequence into exactly `days` non-empty days. */
function splitEvenly(chapters: ChapterRef[], days: number): ChapterRef[][] {
  if (chapters.length < days) throw new Error("fewer chapters than days");
  return Array.from({ length: days }, (_, d) =>
    chapters.slice(Math.floor((d * chapters.length) / days), Math.floor(((d + 1) * chapters.length) / days)),
  );
}

/** Interleaves two sequences proportionally (used to weave Psalms and Proverbs through the NT). */
function interleave(a: ChapterRef[], b: ChapterRef[]): ChapterRef[] {
  const tagged = [
    ...a.map((c, i) => ({ c, pos: (i + 0.5) / a.length })),
    ...b.map((c, i) => ({ c, pos: (i + 0.5) / b.length })),
  ];
  return tagged.sort((x, y) => x.pos - y.pos).map((t) => t.c);
}

/** Collapses consecutive chapters of one book into ranges. */
function toRows(dayIndex: number, chapters: ChapterRef[]) {
  const rows: Array<{ dayIndex: number; osis: string; chapterStart: number; chapterEnd: number }> = [];
  for (const c of chapters) {
    const last = rows.at(-1);
    if (last && last.osis === c.osis && last.chapterEnd === c.chapter - 1) last.chapterEnd = c.chapter;
    else rows.push({ dayIndex, osis: c.osis, chapterStart: c.chapter, chapterEnd: c.chapter });
  }
  return rows;
}

const CHRONOLOGICAL_BOOKS = [
  "Gen", "Job", "Exod", "Lev", "Num", "Deut", "Josh", "Judg", "Ruth", "1Sam", "2Sam", "1Chr", "Ps", "1Kgs", "Prov",
  "Eccl", "Song", "2Kgs", "2Chr", "Obad", "Joel", "Jonah", "Amos", "Hos", "Isa", "Mic", "Nah", "Zeph", "Hab", "Jer",
  "Lam", "Ezek", "Dan", "Ezra", "Hag", "Zech", "Esth", "Neh", "Mal",
  "Matt", "Mark", "Luke", "John", "Acts", "Jas", "Gal", "1Thess", "2Thess", "1Cor", "2Cor", "Rom", "Eph", "Phil",
  "Col", "Phlm", "1Tim", "Titus", "1Pet", "Heb", "2Tim", "2Pet", "Jude", "1John", "2John", "3John", "Rev",
];

function buildPlans() {
  const canonical = PROTESTANT_CANON.map((b) => b.osis);
  if (new Set(CHRONOLOGICAL_BOOKS).size !== 66 || !canonical.every((o) => CHRONOLOGICAL_BOOKS.includes(o))) {
    throw new Error("chronological order must contain each of the 66 books once");
  }

  const ot = canonical.filter((o) => BOOK_BY_OSIS[o].testament === "OT" && o !== "Ps" && o !== "Prov");
  const nt = canonical.filter((o) => BOOK_BY_OSIS[o].testament === "NT");
  const otTrack = splitEvenly(chaptersOf(ot), DAYS);
  const ntTrack = splitEvenly(interleave(chaptersOf(nt), chaptersOf(["Ps", "Prov"])), DAYS);

  return [
    {
      slug: "canonical-365",
      name: "Cover to Cover",
      kind: "canonical" as const,
      description: "Genesis to Revelation in canonical order, about three to four chapters a day for 365 days.",
      days: splitEvenly(chaptersOf(canonical), DAYS),
    },
    {
      slug: "chronological-365",
      name: "Chronological",
      kind: "chronological" as const,
      description:
        "The 66 books in an approximate historical order (book by book; scholars date some books differently), 365 days.",
      days: splitEvenly(chaptersOf(CHRONOLOGICAL_BOOKS), DAYS),
    },
    {
      slug: "bible-in-a-year",
      name: "Bible in a Year",
      kind: "yearly" as const,
      description:
        "Two readings a day for 365 days: an Old Testament track, and the New Testament woven with Psalms and Proverbs.",
      days: otTrack.map((d, i) => [...d, ...ntTrack[i]]),
    },
  ];
}

async function main() {
  const { db, close } = connect();
  try {
    for (const p of buildPlans()) {
      const rows = p.days.flatMap((chapters, i) => toRows(i + 1, chapters));
      await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(plan)
          .values({ slug: p.slug, name: p.name, description: p.description, kind: p.kind, dayCount: p.days.length, published: true })
          .onConflictDoUpdate({
            target: plan.slug,
            set: { name: p.name, description: p.description, kind: p.kind, dayCount: p.days.length },
          })
          .returning({ id: plan.id });
        await tx.delete(planDay).where(eq(planDay.planId, row.id));
        for (let i = 0; i < rows.length; i += 1000) {
          await tx.insert(planDay).values(rows.slice(i, i + 1000).map((r) => ({ ...r, planId: row.id })));
        }
      });
      const chapters = p.days.reduce((s, d) => s + d.length, 0);
      console.log(`✓ ${p.slug}: ${p.days.length} days, ${chapters} chapters, ${rows.length} rows`);
    }
  } finally {
    await close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
