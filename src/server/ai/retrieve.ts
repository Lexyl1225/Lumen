import "server-only";
import { extractReferences, expandRef, type ChapterMap } from "@/lib/reference-parser";
import { verseId, verseLabel } from "@/lib/verse-id";
import type { ChatMode, RetrievedChunkRecord } from "@/db/schema";
import {
  getChapterMap,
  getStoredEmbedding,
  getVerseRange,
  getVersesByIds,
  hasEmbeddings,
  searchAnyTerms,
  vectorNeighbors,
  type VerseRow,
} from "../bible/queries";
import { embedQuery } from "./client";

export type ChunkSource = RetrievedChunkRecord["source"];

export interface Chunk {
  id: string;
  translation: string;
  osis: string;
  chapter: number;
  number: number;
  ref: string;
  text: string;
  source: ChunkSource;
}

export interface PinInput {
  osis: string;
  chapter: number;
  start: number;
  end: number;
}

export interface Retrieval {
  translation: string;
  chapterMap: ChapterMap;
  pinned: Chunk[];
  before: Chunk[];
  after: Chunk[];
  /** Everything the model may quote or cite, in priority order, capped. */
  chunks: Chunk[];
  allowed: Set<string>;
  usedVector: boolean;
}

/** Context caps keep prompts small and predictable. */
const MAX_CHUNKS = 48;
const MAX_CHARS = 12_000;
const MAX_VERSES_PER_REF = 30;
const MAX_REFS = 4;
const CONTEXT_RADIUS = 3;

function toChunk(v: VerseRow, source: ChunkSource): Chunk {
  return {
    id: v.id,
    translation: v.translationId,
    osis: v.osis,
    chapter: v.chapter,
    number: v.number,
    ref: verseLabel(v.osis, v.chapter, v.number),
    text: v.text,
    source,
  };
}

function averageVectors(vectors: number[][]): number[] {
  const out = new Array(vectors[0].length).fill(0);
  for (const v of vectors) for (let i = 0; i < v.length; i++) out[i] += v[i] / vectors.length;
  return out;
}

/** Normalizes a question before retrieval: whitespace, quotes, length. */
export function normalizeQuestion(q: string): string {
  return q
    .normalize("NFKC")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2000);
}

export async function retrieve(params: {
  translation: string;
  mode: ChatMode;
  pin?: PinInput | null;
  question?: string | null;
}): Promise<Retrieval> {
  const { translation, mode, pin } = params;
  const question = params.question ? normalizeQuestion(params.question) : "";
  const chapterMap = await getChapterMap(translation);
  const embeddingsReady = await hasEmbeddings(translation);

  const ordered: Chunk[] = [];
  const seen = new Set<string>();
  const add = (rows: VerseRow[], source: ChunkSource) => {
    const added: Chunk[] = [];
    for (const r of rows) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      const c = toChunk(r, source);
      ordered.push(c);
      added.push(c);
    }
    return added;
  };

  // 1. The pinned selection and up to three verses either side (same chapter), from the database.
  let pinned: Chunk[] = [];
  let before: Chunk[] = [];
  let after: Chunk[] = [];
  if (pin) {
    const window = await getVerseRange(translation, pin.osis, pin.chapter, Math.max(1, pin.start - CONTEXT_RADIUS), pin.end + CONTEXT_RADIUS);
    pinned = add(window.filter((v) => v.number >= pin.start && v.number <= pin.end), "pin");
    before = add(window.filter((v) => v.number < pin.start), "context");
    after = add(window.filter((v) => v.number > pin.end), "context");
  }

  // 2. References named in the question ("John 3:16", "Psalm 23").
  if (question) {
    const refs = extractReferences(question, { chapterMap }).slice(0, MAX_REFS);
    for (const ref of refs) {
      const ids = expandRef(ref, chapterMap)
        .slice(0, MAX_VERSES_PER_REF)
        .map((v) => verseId(translation, ref.osis, v.chapter, v.verse));
      const rows = await getVersesByIds(ids);
      rows.sort((a, b) => a.chapter - b.chapter || a.number - b.number);
      add(rows, "ref");
    }
  }

  // 3. Cross-references for "Help me understand": nearest verses outside the pinned chapter.
  let usedVector = false;
  if (pin && mode === "understand") {
    let found = false;
    if (embeddingsReady) {
      const stored = (await Promise.all(pinned.slice(0, 8).map((c) => getStoredEmbedding(c.id)))).filter(
        (e): e is number[] => Array.isArray(e),
      );
      if (stored.length) {
        const neighbors = await vectorNeighbors(averageVectors(stored), {
          translationId: translation,
          limit: 6,
          excludeOsisChapter: { osis: pin.osis, chapter: pin.chapter },
        });
        found = add(neighbors, "crossref").length > 0;
        usedVector = true;
      }
    }
    if (!found && pinned.length) {
      const related = await searchAnyTerms(pinned.map((c) => c.text).join(" "), {
        translationId: translation,
        limit: 6,
        excludeOsisChapter: { osis: pin.osis, chapter: pin.chapter },
      });
      add(related, "crossref");
    }
  }

  // 4. Full-text hits and semantic neighbors for the question.
  if (question) {
    add(await searchAnyTerms(question, { translationId: translation, limit: mode === "ask" ? 8 : 4 }), "fts");
    if (embeddingsReady && mode === "ask") {
      try {
        const vec = await embedQuery(question);
        add(await vectorNeighbors(vec, { translationId: translation, limit: 8 }), "vector");
        usedVector = true;
      } catch (err) {
        console.warn("[retrieve] semantic step skipped:", (err as Error).message);
      }
    }
  }

  // Cap the context: priority order is preserved, the pin always survives.
  const chunks: Chunk[] = [];
  let chars = 0;
  for (const c of ordered) {
    const essential = c.source === "pin";
    if (!essential && (chunks.length >= MAX_CHUNKS || chars + c.text.length > MAX_CHARS)) continue;
    chunks.push(c);
    chars += c.text.length;
  }
  const kept = new Set(chunks.map((c) => c.id));

  return {
    translation,
    chapterMap,
    pinned,
    before: before.filter((c) => kept.has(c.id)),
    after: after.filter((c) => kept.has(c.id)),
    chunks,
    allowed: kept,
    usedVector,
  };
}

export function retrievalRecord(r: Retrieval): RetrievedChunkRecord[] {
  return r.chunks.map((c) => ({ id: c.id, source: c.source }));
}
