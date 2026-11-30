import type { VerseRow as VerseData } from "@/server/bible/queries";
import { ParallelPane } from "./ParallelPane";
import { VerseRow } from "./VerseRow";

export interface ChapterUserMarks {
  highlights: Record<number, string>;
  bookmarks: number[];
  noteVerses: number[];
}

/** The chapter text. Server Component; no pagination inside a chapter. */
export function ChapterView({
  verses,
  marks,
  parallel,
}: {
  verses: VerseData[];
  marks: ChapterUserMarks | null;
  parallel: { shortName: string; primaryShortName: string; verses: VerseData[]; note?: string } | null;
}) {
  const bookmarked = new Set(marks?.bookmarks ?? []);
  const noted = new Set(marks?.noteVerses ?? []);

  if (parallel) {
    return <ParallelPane primary={verses} secondary={parallel.verses} marks={marks} labels={parallel} />;
  }

  return (
    <div className="scripture">
      {verses.map((v) => (
        <VerseRow
          key={v.id}
          number={v.number}
          text={v.text}
          highlight={marks?.highlights[v.number]}
          bookmarked={bookmarked.has(v.number)}
          hasNote={noted.has(v.number)}
        />
      ))}
    </div>
  );
}
