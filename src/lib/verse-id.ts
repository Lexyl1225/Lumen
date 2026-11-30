/**
 * The verse key used everywhere: {translation}:{osis}:{chapter}:{verse}
 * e.g. "kjv:John:3:16". Pure helpers, safe on client and server.
 */
import { bookName } from "./canon";

export interface VerseKey {
  translation: string;
  osis: string;
  chapter: number;
  verse: number;
}

const VERSE_ID = /^([a-z0-9-]{2,32}):([1-3]?[A-Za-z]{2,8}):(\d{1,3}):(\d{1,3})$/;

export function verseId(translation: string, osis: string, chapter: number, verse: number): string {
  return `${translation}:${osis}:${chapter}:${verse}`;
}

export function parseVerseId(id: string): VerseKey | null {
  const m = VERSE_ID.exec(id);
  if (!m) return null;
  return { translation: m[1], osis: m[2], chapter: Number(m[3]), verse: Number(m[4]) };
}

export function isVerseId(id: string): boolean {
  return VERSE_ID.test(id);
}

/** "John 3:16" or "John 3:16–18". */
export function verseLabel(osis: string, chapter: number, verseStart?: number | null, verseEnd?: number | null): string {
  const book = bookName(osis);
  if (verseStart == null) return `${book} ${chapter}`;
  if (verseEnd != null && verseEnd !== verseStart) return `${book} ${chapter}:${verseStart}–${verseEnd}`;
  return `${book} ${chapter}:${verseStart}`;
}

/** Shareable deep link. The hash selects and scrolls to the verse range. */
export function readHref(
  translation: string,
  osis: string,
  chapter: number,
  verseStart?: number | null,
  verseEnd?: number | null,
): string {
  const base = `/read/${translation}/${osis}/${chapter}`;
  if (verseStart == null) return base;
  return verseEnd != null && verseEnd !== verseStart ? `${base}#v${verseStart}-${verseEnd}` : `${base}#v${verseStart}`;
}

/** Parses "#v16" or "#v16-18" into a range. */
export function parseVerseHash(hash: string): { start: number; end: number } | null {
  const m = /^#?v(\d{1,3})(?:-(\d{1,3}))?$/.exec(hash);
  if (!m) return null;
  const start = Number(m[1]);
  const end = m[2] ? Number(m[2]) : start;
  return end >= start ? { start, end } : { start: end, end: start };
}
