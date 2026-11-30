/**
 * Pure Bible reference parser. No I/O, no imports from server code.
 *
 *   parseReference("Jn 3:16-18; 1 Cor 13", { chapterMap })
 *   extractReferences("what does psalm 23 say about fear?", { chapterMap })
 *
 * Book names resolve through the explicit alias map in canon.ts. Ambiguous
 * abbreviations are refused rather than guessed. Chapters and verses are
 * validated against the chapter map of the active translation when given.
 */
import { ALIAS_TO_OSIS, AMBIGUOUS_ALIASES, BOOK_BY_OSIS, bookName } from "./canon";

/** osis → verse count of each chapter (index 0 is chapter 1). */
export type ChapterMap = Record<string, number[]>;

export interface ParsedRef {
  osis: string;
  chapter: number;
  /** null means the whole chapter (through chapterEnd). */
  verseStart: number | null;
  chapterEnd: number;
  verseEnd: number | null;
}

export type ParseErrorReason =
  | "syntax"
  | "unknown_book"
  | "ambiguous_book"
  | "book_not_in_translation"
  | "chapter_out_of_range"
  | "verse_out_of_range"
  | "reversed_range";

export interface ParseError {
  input: string;
  reason: ParseErrorReason;
  message: string;
}

export type ParseResult = { ok: true; refs: ParsedRef[] } | { ok: false; refs: ParsedRef[]; errors: ParseError[] };

export interface ParseOptions {
  /** Verse counts per chapter for the active translation. Strongly recommended. */
  chapterMap?: ChapterMap;
}

export type BookResolution =
  | { kind: "book"; osis: string }
  | { kind: "ambiguous"; candidates: string[] }
  | { kind: "unknown" };

export function normalizeBookToken(raw: string): string {
  let s = raw.toLowerCase().replace(/\./g, " ").replace(/\s+/g, " ").trim();
  s = s
    .replace(/^(first|1st)\s+/, "1 ")
    .replace(/^(second|2nd)\s+/, "2 ")
    .replace(/^(third|3rd)\s+/, "3 ")
    .replace(/^iii\s+/, "3 ")
    .replace(/^ii\s+/, "2 ")
    .replace(/^i\s+/, "1 ");
  // Roman numeral glued to a book: "IICor", "IJohn" — only when the remainder is itself a book alias.
  const glued = /^(iii|ii|i)([a-z]{2,}.*)$/.exec(s.replace(/\s+/g, ""));
  const compact = s.replace(/\s+/g, "");
  if (!(compact in ALIAS_TO_OSIS) && glued) {
    const n = glued[1].length;
    const candidate = `${n}${glued[2]}`;
    if (candidate in ALIAS_TO_OSIS) return candidate;
  }
  return compact;
}

export function resolveBook(raw: string): BookResolution {
  const key = normalizeBookToken(raw);
  if (key in AMBIGUOUS_ALIASES) return { kind: "ambiguous", candidates: AMBIGUOUS_ALIASES[key] };
  const osis = ALIAS_TO_OSIS[key];
  if (osis) return { kind: "book", osis };
  return { kind: "unknown" };
}

function chapterCount(osis: string, map?: ChapterMap): number | null {
  if (map) return map[osis]?.length ?? null;
  return BOOK_BY_OSIS[osis]?.chapters ?? null;
}

const BOOK_PART = String.raw`((?:(?:[123]|iii|ii|i|first|second|third|1st|2nd|3rd)\s*\.?\s*)?[a-z][a-z.]*(?:\s+of\s+[a-z]+)?)`;
const NUM_PART = String.raw`(\d{1,3})(?:\s*[:.]\s*(\d{1,3}))?(?:\s*[-–—]\s*(\d{1,3})(?:\s*[:.]\s*(\d{1,3}))?)?`;
const STRICT_SEGMENT = new RegExp(String.raw`^\s*${BOOK_PART}\s*${NUM_PART}\s*$`, "i");
const CONTINUATION_SEGMENT = new RegExp(String.raw`^\s*${NUM_PART}\s*$`, "i");

interface Numbers {
  c1: number;
  v1: number | null;
  n2: number | null;
  n3: number | null;
}

function buildRef(osis: string, nums: Numbers, map: ChapterMap | undefined, input: string): ParsedRef | ParseError {
  const count = chapterCount(osis, map);
  if (count == null) {
    return { input, reason: "book_not_in_translation", message: `${bookName(osis)} is not in this translation.` };
  }

  let ref: ParsedRef;
  const { c1, v1, n2, n3 } = nums;
  if (count === 1 && v1 == null && n3 == null) {
    // Single-chapter books: "Jude 5" and "Jude 3-5" are verses of chapter 1.
    ref = c1 === 1 && n2 == null
      ? { osis, chapter: 1, verseStart: null, chapterEnd: 1, verseEnd: null }
      : { osis, chapter: 1, verseStart: c1, chapterEnd: 1, verseEnd: n2 ?? c1 };
  } else if (v1 == null) {
    if (n3 != null) return { input, reason: "syntax", message: `"${input}" mixes a chapter range with a verse.` };
    ref = { osis, chapter: c1, verseStart: null, chapterEnd: n2 ?? c1, verseEnd: null };
  } else if (n2 == null) {
    ref = { osis, chapter: c1, verseStart: v1, chapterEnd: c1, verseEnd: v1 };
  } else if (n3 == null) {
    ref = { osis, chapter: c1, verseStart: v1, chapterEnd: c1, verseEnd: n2 };
  } else {
    ref = { osis, chapter: c1, verseStart: v1, chapterEnd: n2, verseEnd: n3 };
  }
  return validateRef(ref, map, input);
}

export function validateRef(ref: ParsedRef, map: ChapterMap | undefined, input = formatRef(ref)): ParsedRef | ParseError {
  const name = bookName(ref.osis);
  const count = chapterCount(ref.osis, map);
  if (count == null) return { input, reason: "book_not_in_translation", message: `${name} is not in this translation.` };
  for (const ch of [ref.chapter, ref.chapterEnd]) {
    if (ch < 1 || ch > count) {
      return { input, reason: "chapter_out_of_range", message: `${name} has ${count} chapter${count === 1 ? "" : "s"}; there is no chapter ${ch}.` };
    }
  }
  if (ref.chapterEnd < ref.chapter) return { input, reason: "reversed_range", message: `"${input}" runs backwards.` };

  const verses = map?.[ref.osis];
  const checks: Array<[number | null, number]> = [
    [ref.verseStart, ref.chapter],
    [ref.verseEnd, ref.chapterEnd],
  ];
  for (const [v, ch] of checks) {
    if (v == null) continue;
    const max = verses ? verses[ch - 1] : Number.POSITIVE_INFINITY;
    if (v < 1 || v > max) {
      return { input, reason: "verse_out_of_range", message: `${name} ${ch} has ${max} verses; there is no verse ${v}.` };
    }
  }
  if (ref.chapter === ref.chapterEnd && ref.verseStart != null && ref.verseEnd != null && ref.verseEnd < ref.verseStart) {
    return { input, reason: "reversed_range", message: `"${input}" runs backwards.` };
  }
  return ref;
}

function isError(x: ParsedRef | ParseError): x is ParseError {
  return "reason" in x;
}

function toNumbers(m: RegExpExecArray, offset: number): Numbers {
  const n = (i: number) => (m[offset + i] ? Number.parseInt(m[offset + i], 10) : null);
  return { c1: n(0)!, v1: n(1), n2: n(2), n3: n(3) };
}

/**
 * Strict parser: the whole input must be one or more references separated by ";".
 * A segment without a book name continues the previous book ("John 3:16; 4:1").
 */
export function parseReference(input: string, options: ParseOptions = {}): ParseResult {
  const refs: ParsedRef[] = [];
  const errors: ParseError[] = [];
  let lastOsis: string | null = null;

  const segments = input.split(";").map((s) => s.trim()).filter(Boolean);
  if (segments.length === 0) {
    return { ok: false, refs, errors: [{ input, reason: "syntax", message: "Empty reference." }] };
  }

  for (const segment of segments) {
    const full = STRICT_SEGMENT.exec(segment);
    let osis: string | null = null;
    let nums: Numbers | null = null;

    if (full) {
      const book = resolveBook(full[1]);
      if (book.kind === "ambiguous") {
        errors.push({
          input: segment,
          reason: "ambiguous_book",
          message: `"${full[1].trim()}" could mean ${book.candidates.map(bookName).join(", ")}. Spell out the book.`,
        });
        continue;
      }
      if (book.kind === "unknown") {
        errors.push({ input: segment, reason: "unknown_book", message: `"${full[1].trim()}" is not a book name I know.` });
        continue;
      }
      osis = book.osis;
      nums = toNumbers(full, 2);
    } else {
      const cont = CONTINUATION_SEGMENT.exec(segment);
      if (cont && lastOsis) {
        osis = lastOsis;
        nums = toNumbers(cont, 1);
      }
    }

    if (!osis || !nums) {
      errors.push({ input: segment, reason: "syntax", message: `"${segment}" is not a reference.` });
      continue;
    }
    const built = buildRef(osis, nums, options.chapterMap, segment);
    if (isError(built)) errors.push(built);
    else {
      refs.push(built);
      lastOsis = osis;
    }
  }

  return errors.length ? { ok: false, refs, errors } : { ok: true, refs };
}

const PROSE_REF = new RegExp(
  String.raw`(?<![a-z0-9])((?:[123]|iii|ii|i|first|second|third)\s?)?([a-z]{2,}\.?(?:\s+of\s+[a-z]+)?)\s?(\d{1,3})(?:\s?[:.]\s?(\d{1,3}))?(?:\s?[-–]\s?(\d{1,3})(?:\s?[:.]\s?(\d{1,3}))?)?(?![0-9])`,
  "gi",
);

/**
 * Loose extraction from free text. Unknown, ambiguous, or out-of-range
 * candidates are skipped. Very short aliases (two letters) only count when a
 * verse is given, so "is 5 enough" does not become Isaiah 5.
 */
export function extractReferences(text: string, options: ParseOptions = {}): ParsedRef[] {
  const out: ParsedRef[] = [];
  const seen = new Set<string>();
  const re = new RegExp(PROSE_REF.source, PROSE_REF.flags);
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const prefix = m[1] ?? "";
    const bookToken = `${prefix}${m[2]}`;
    const book = resolveBook(bookToken);
    if (book.kind !== "book") {
      // "with 1 Cor 13": a non-book word may have swallowed the next book's numeral. Rescan after the first word.
      const firstWord = /^\S+/.exec(m[0])?.[0].length ?? 1;
      re.lastIndex = m.index + firstWord;
      continue;
    }
    const compact = normalizeBookToken(bookToken);
    if (compact.replace(/^\d/, "").length <= 2 && !m[4]) continue;
    const built = buildRef(
      book.osis,
      {
        c1: Number(m[3]),
        v1: m[4] ? Number(m[4]) : null,
        n2: m[5] ? Number(m[5]) : null,
        n3: m[6] ? Number(m[6]) : null,
      },
      options.chapterMap,
      m[0],
    );
    if (isError(built)) continue;
    const key = refKey(built);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(built);
    }
  }
  return out;
}

/** Machine form: "John 3:16-18", "John 3:16-4:2", "John 3", "John 3-4". */
export function refKey(ref: ParsedRef): string {
  return formatRef(ref, { osis: true, dash: "-" });
}

/** Display form with the full book name and an en dash: "John 3:16–18". */
export function formatRef(ref: ParsedRef, opts: { osis?: boolean; dash?: string } = {}): string {
  const book = opts.osis ? ref.osis : bookName(ref.osis);
  const dash = opts.dash ?? "–";
  if (ref.verseStart == null) {
    return ref.chapterEnd !== ref.chapter ? `${book} ${ref.chapter}${dash}${ref.chapterEnd}` : `${book} ${ref.chapter}`;
  }
  if (ref.chapterEnd !== ref.chapter) return `${book} ${ref.chapter}:${ref.verseStart}${dash}${ref.chapterEnd}:${ref.verseEnd}`;
  if (ref.verseEnd != null && ref.verseEnd !== ref.verseStart) return `${book} ${ref.chapter}:${ref.verseStart}${dash}${ref.verseEnd}`;
  return `${book} ${ref.chapter}:${ref.verseStart}`;
}

/** Every (chapter, verse) pair a reference covers. Requires the chapter map for whole chapters and cross-chapter ranges. */
export function expandRef(ref: ParsedRef, map: ChapterMap): Array<{ chapter: number; verse: number }> {
  const counts = map[ref.osis];
  if (!counts) return [];
  const out: Array<{ chapter: number; verse: number }> = [];
  for (let ch = ref.chapter; ch <= ref.chapterEnd; ch++) {
    const max = counts[ch - 1] ?? 0;
    const from = ch === ref.chapter && ref.verseStart != null ? ref.verseStart : 1;
    const to = ch === ref.chapterEnd && ref.verseEnd != null ? ref.verseEnd : max;
    for (let v = from; v <= Math.min(to, max); v++) out.push({ chapter: ch, verse: v });
  }
  return out;
}
