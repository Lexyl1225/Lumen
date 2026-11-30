/**
 * Reading-plan text format used by the admin editor. One line per day:
 *
 *   Gen 1-3; Matt 1
 *   Day 2: Gen 4-6; Matt 2
 *   # comments and blank lines are ignored
 *
 * Days assign whole chapters. References are checked with the reference parser.
 */
import { parseReference, type ChapterMap } from "./reference-parser";

export interface PlanDayRow {
  dayIndex: number;
  osis: string;
  chapterStart: number;
  chapterEnd: number;
}

export type PlanParse = { ok: true; rows: PlanDayRow[]; dayCount: number } | { ok: false; error: string };

export function parsePlanDays(text: string, chapterMap: ChapterMap): PlanParse {
  const rows: PlanDayRow[] = [];
  let day = 0;
  const lines = text.split(/\r?\n/);
  for (const [i, raw] of lines.entries()) {
    const line = raw.replace(/#.*$/, "").replace(/^\s*day\s*\d+\s*[:.-]\s*/i, "").trim();
    if (!line) continue;
    day++;
    const parsed = parseReference(line, { chapterMap });
    if (!parsed.ok) return { ok: false, error: `Line ${i + 1}: ${parsed.errors[0].message}` };
    for (const ref of parsed.refs) {
      if (ref.verseStart != null) {
        return { ok: false, error: `Line ${i + 1}: plans assign whole chapters ("${line}").` };
      }
      rows.push({ dayIndex: day, osis: ref.osis, chapterStart: ref.chapter, chapterEnd: ref.chapterEnd });
    }
  }
  if (day === 0) return { ok: false, error: "Add at least one day." };
  if (day > 1000) return { ok: false, error: "Plans are limited to 1000 days." };
  return { ok: true, rows, dayCount: day };
}

export function planDaysToText(rows: PlanDayRow[], bookLabel: (osis: string) => string = (o) => o): string {
  const byDay = new Map<number, PlanDayRow[]>();
  for (const r of rows) byDay.set(r.dayIndex, [...(byDay.get(r.dayIndex) ?? []), r]);
  return [...byDay.keys()]
    .sort((a, b) => a - b)
    .map((d) =>
      byDay
        .get(d)!
        .map((r) => `${bookLabel(r.osis)} ${r.chapterStart}${r.chapterEnd !== r.chapterStart ? `-${r.chapterEnd}` : ""}`)
        .join("; "),
    )
    .join("\n");
}
