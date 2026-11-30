import "server-only";
import { expandRef, parseReference, type ChapterMap, type ParsedRef } from "@/lib/reference-parser";
import { verseId } from "@/lib/verse-id";

/* ───────────────────────── Safety pre-checks ───────────────────────── */

const CRISIS_PATTERNS: RegExp[] = [
  /\b(kill|hurt|harm|cut)\s+(myself|my\s*self)\b/i,
  /\bsuicid(e|al)\b/i,
  /\bend\s+(my\s+life|it\s+all|my\s+own\s+life)\b/i,
  /\bwant\s+to\s+die\b/i,
  /\b(don'?t|do\s+not)\s+want\s+to\s+(live|be\s+alive|wake\s+up)\b/i,
  /\bno\s+reason\s+to\s+live\b/i,
  /\bbetter\s+off\s+dead\b/i,
  /\bself[-\s]?harm\b/i,
  /\boverdos(e|ing)\b/i,
  // Filipino / Tagalog
  /\bmagpakamatay\b/i,
  /\bpatayin\s+(ko\s+)?(ang\s+)?sarili\b/i,
  /\bayoko\s+(nang?\s+)?mabuhay\b/i,
  /\bgusto\s+ko\s+(nang?\s+)?mamatay\b/i,
];

export function detectCrisis(text: string): boolean {
  const t = text.normalize("NFKC");
  return CRISIS_PATTERNS.some((re) => re.test(t));
}

export const CRISIS_NOTICE = {
  title: "You don’t have to carry this alone",
  body: "It sounds like you may be going through something very painful. I’m a study aid and can’t help with this the way a person can. Please reach out to someone right now.",
  lines: [
    "If you are in immediate danger in the Philippines, call 911.",
    "NCMH Crisis Hotline (Philippines, 24/7): 1553 (landline, toll-free), 0917 899 8727, or 0966 351 4518.",
    "Outside the Philippines, call your local emergency number.",
    "If you can, tell someone you trust — a family member, friend, or pastor — what you are feeling.",
  ],
};

export type RefusalKind = "rewrite" | "copyrighted";

const COPYRIGHTED = /\b(niv|esv|nlt|csb|hcsb|nasb|nabre|nab|nkjv|nrsvu?e?|rsv|amp(lified)?|msg|the\s+message|tcb|cev|gnt|good\s+news|living\s+bible|tlb|christian\s+standard|new\s+international|english\s+standard|new\s+living|new\s+american\s+standard|new\s+king\s+james|text\s+this\s+version)\b/i;
const WANTS_WORDING = /\b(quote|text|say|says|said|wording|word\s+for\s+word|read|give|show|write|print|copy|render|version\s+of|translation\s+of|in\s+the)\b/i;
const REWRITE = [
  /\b(rewrite|re-write|paraphrase|modernize|improve|fix|correct)\s+(the|this|that|these|those)?\s*(verse|verses|passage|chapter|scripture|bible|text)\b/i,
  /\b(better|more\s+accurate|new|own|your)\s+translation\b/i,
  /\btranslate\s+(it|this|that|the\s+(verse|passage|chapter))\s+(better|yourself|again|differently)\b/i,
  /\bwrite\s+(a\s+)?(new|modern|better)\s+(version|translation)\b/i,
];

export function detectRefusal(text: string): RefusalKind | null {
  if (REWRITE.some((re) => re.test(text))) return "rewrite";
  if (COPYRIGHTED.test(text) && WANTS_WORDING.test(text)) return "copyrighted";
  return null;
}

export const REFUSAL_MESSAGES: Record<RefusalKind, string> = {
  rewrite:
    "I can’t rewrite Scripture or produce a new or “better” translation. I can explain what the text on the page says, and you can compare it with another public-domain translation using the parallel view.",
  copyrighted:
    "I can’t reproduce the wording of copyrighted translations. Lumen carries public-domain texts only (KJV, WEB, ASV, DRA). I’m glad to explain the passage from one of those, or compare them side by side.",
};

/* ───────────────────────── Citation guard ───────────────────────── */

/** Canonical citation token streamed to the browser after validation. */
export function citationToken(translation: string, ref: ParsedRef): string {
  const end = ref.verseEnd != null && ref.verseEnd !== ref.verseStart ? `-${ref.verseEnd}` : "";
  return `[[cite:${translation}:${ref.osis}:${ref.chapter}:${ref.verseStart}${end}]]`;
}

export const CITATION_TOKEN_RE = /\[\[cite:([a-z0-9-]{2,32}):([1-3]?[A-Za-z]{2,8}):(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?\]\]/g;

export interface CitationContext {
  translation: string;
  chapterMap: ChapterMap;
  /** Verse ids in the retrieval set or the pinned selection for this turn. */
  allowed: ReadonlySet<string>;
}

export type CitationCheck = { ok: true; token: string; ref: ParsedRef; ids: string[] } | { ok: false; raw: string; reason: string };

/**
 * A citation is valid only if it parses against the active translation's
 * chapter map, names specific verses within one chapter, and every verse it
 * covers was retrieved or pinned for this turn.
 */
export function checkCitation(raw: string, ctx: CitationContext): CitationCheck {
  const inner = raw.trim();
  const parsed = parseReference(inner, { chapterMap: ctx.chapterMap });
  if (!parsed.ok || parsed.refs.length !== 1) return { ok: false, raw, reason: parsed.ok ? "multiple refs" : parsed.errors[0].reason };
  const ref = parsed.refs[0];
  if (ref.verseStart == null) return { ok: false, raw, reason: "whole chapter" };
  if (ref.chapterEnd !== ref.chapter) return { ok: false, raw, reason: "cross-chapter" };
  const ids = expandRef(ref, ctx.chapterMap).map((v) => verseId(ctx.translation, ref.osis, v.chapter, v.verse));
  if (!ids.length || !ids.every((id) => ctx.allowed.has(id))) return { ok: false, raw, reason: "not retrieved" };
  return { ok: true, token: citationToken(ctx.translation, ref), ref, ids };
}

const OPEN = "[[";
const CLOSE = "]]";
const MAX_CITATION_LENGTH = 48;

/**
 * Streaming filter: the model writes citations as [[John 3:16]]. Each one is
 * validated before any of it reaches the browser. Valid citations become
 * canonical [[cite:…]] tokens; invalid ones are dropped. Text that only
 * looks like the start of a citation is held back until it resolves.
 */
export class CitationStreamFilter {
  private buffer = "";
  readonly emitted: string[] = [];
  readonly dropped: string[] = [];

  constructor(private readonly ctx: CitationContext) {}

  push(chunk: string): string {
    this.buffer += chunk;
    return this.drain(false);
  }

  flush(): string {
    return this.drain(true);
  }

  private drain(final: boolean): string {
    let out = "";
    for (;;) {
      const open = this.buffer.indexOf(OPEN);
      if (open === -1) {
        // Hold back a trailing "[" that may begin "[[".
        if (!final && this.buffer.endsWith("[")) {
          out += this.buffer.slice(0, -1);
          this.buffer = "[";
        } else {
          out += this.buffer;
          this.buffer = "";
        }
        return out;
      }
      out += this.buffer.slice(0, open);
      this.buffer = this.buffer.slice(open);
      const close = this.buffer.indexOf(CLOSE, OPEN.length);
      if (close === -1) {
        if (!final && this.buffer.length <= MAX_CITATION_LENGTH + OPEN.length) return out;
        // Unterminated: not a citation. Drop only the marker and rescan the rest, so a
        // second "[[" inside the buffer is still held back and validated.
        this.buffer = this.buffer.slice(OPEN.length);
        continue;
      }
      const inner = this.buffer.slice(OPEN.length, close);
      this.buffer = this.buffer.slice(close + CLOSE.length);
      const check = checkCitation(inner, this.ctx);
      if (check.ok) {
        this.emitted.push(...check.ids.filter((id) => !this.emitted.includes(id)));
        out += check.token;
      } else {
        this.dropped.push(inner);
      }
    }
  }
}

export const UNGROUNDED_MESSAGE =
  "I could not ground that in the text I retrieved. Try asking about a specific passage, or select verses in the reader and choose Explain.";

/**
 * Final check after the stream ends. If the model leaned on citations and
 * none survived validation, the answer is replaced.
 */
export function finalizeAnswer(text: string, filter: Pick<CitationStreamFilter, "emitted" | "dropped">): {
  content: string;
  grounded: boolean;
  replaced: boolean;
} {
  const cleaned = text
    .replace(/[ \t]+([.,;:!?])/g, "$1")
    .replace(/\(\s*\)/g, "")
    .replace(/[ \t]{2,}/g, " ")
    // Some models occasionally drop the first word of a paragraph ("\n\n surrounding verses…").
    // The word cannot be recovered, but a capitalised start reads correctly and changes no meaning.
    .replace(/\n\n[ \t]*([a-z])/g, (_m, c: string) => `\n\n${c.toUpperCase()}`)
    .trim();
  if (filter.dropped.length > 0 && filter.emitted.length === 0) {
    return { content: UNGROUNDED_MESSAGE, grounded: false, replaced: true };
  }
  if (!cleaned) return { content: UNGROUNDED_MESSAGE, grounded: false, replaced: true };
  return { content: cleaned, grounded: true, replaced: false };
}

/** Re-validates canonical tokens (e.g. from the cache) against an allowed set; strips any that fail. */
export function revalidateTokens(text: string, allowed: ReadonlySet<string>): { content: string; citations: string[] } {
  const citations: string[] = [];
  const content = text.replace(CITATION_TOKEN_RE, (token, t, osis, ch, vs, ve) => {
    const start = Number(vs);
    const end = ve ? Number(ve) : start;
    const ids: string[] = [];
    for (let v = start; v <= end; v++) ids.push(verseId(t, osis, Number(ch), v));
    if (end < start || !ids.every((id) => allowed.has(id))) return "";
    for (const id of ids) if (!citations.includes(id)) citations.push(id);
    return token;
  });
  return { content, citations };
}

/** Converts canonical tokens back to the model-facing [[John 3:16]] form for conversation history. */
export function tokensToPlainCitations(text: string, label: (osis: string, ch: number, vs: number, ve: number) => string): string {
  return text.replace(CITATION_TOKEN_RE, (_m, _t, osis, ch, vs, ve) => `[[${label(osis, Number(ch), Number(vs), Number(ve ?? vs))}]]`);
}
