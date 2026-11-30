import type { VerseRow as VerseData } from "@/server/bible/queries";
import type { ChapterUserMarks } from "./ChapterView";
import { VerseRow } from "./VerseRow";

/**
 * Same chapter in a second public-domain translation, aligned by verse number.
 * A verse missing on either side renders an em dash, never invented text.
 */
export function ParallelPane({
  primary,
  secondary,
  marks,
  labels,
}: {
  primary: VerseData[];
  secondary: VerseData[];
  marks: ChapterUserMarks | null;
  labels: { shortName: string; primaryShortName: string; note?: string };
}) {
  const a = new Map(primary.map((v) => [v.number, v]));
  const b = new Map(secondary.map((v) => [v.number, v]));
  const numbers = [...new Set([...a.keys(), ...b.keys()])].sort((x, y) => x - y);
  const bookmarked = new Set(marks?.bookmarks ?? []);
  const noted = new Set(marks?.noteVerses ?? []);

  return (
    <div>
      {labels.note ? (
        <p className="mb-4 rounded-md border border-rule bg-surface px-3 py-2 text-sm text-muted">{labels.note}</p>
      ) : null}
      <div className="mb-2 hidden grid-cols-2 gap-6 text-xs font-semibold uppercase tracking-[0.12em] text-muted md:grid">
        <span className="pl-8">{labels.primaryShortName}</span>
        <span>{labels.shortName}</span>
      </div>
      <div className="scripture">
        {numbers.map((n) => {
          const left = a.get(n);
          const right = b.get(n);
          return (
            <div key={n} className="grid gap-x-6 md:grid-cols-2">
              {left ? (
                <VerseRow
                  number={n}
                  text={left.text}
                  highlight={marks?.highlights[n]}
                  bookmarked={bookmarked.has(n)}
                  hasNote={noted.has(n)}
                />
              ) : (
                <p className="relative py-[0.15em] pl-[2.1rem] text-faint">
                  <span className="verse-num" aria-hidden>
                    {n}
                  </span>
                  <span aria-label={`Verse ${n} is not in ${labels.primaryShortName}`}>—</span>
                </p>
              )}
              <p
                lang="en"
                className="mb-2 border-l border-rule pl-3 text-[0.9em] text-ink-soft md:mb-0 md:border-0 md:pl-0 md:pt-[0.15em] md:text-[1em]"
              >
                <span className="mr-1 font-sans text-[0.6em] font-semibold uppercase tracking-wider text-faint md:hidden">
                  {labels.shortName}
                </span>
                {right ? (
                  <>
                    <span className="sr-only">
                      {labels.shortName} verse {n}.{" "}
                    </span>
                    {right.text}
                  </>
                ) : (
                  <span aria-label={`Verse ${n} is not in ${labels.shortName}`}>—</span>
                )}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
