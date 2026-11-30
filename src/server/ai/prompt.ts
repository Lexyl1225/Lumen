import "server-only";
import { desc } from "drizzle-orm";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { db } from "@/db/client";
import { promptVersion, type ChatMode, type Tradition } from "@/db/schema";
import { verseLabel } from "@/lib/verse-id";
import { aiConfig } from "./client";
import { tokensToPlainCitations } from "./guardrails";
import type { Chunk, Retrieval } from "./retrieve";

/**
 * The default system prompt. Admins edit the live copy in /admin/bot; every
 * save creates a new prompt_version row. This constant is the fallback used
 * when no row exists (reported as prompt version 0).
 */
export const DEFAULT_SYSTEM_PROMPT = `You are Lumen, a careful Bible study aid inside a public-domain Bible reading app. You help readers understand the text in front of them. You are not a pastor, counselor, doctor, lawyer, or financial adviser.

Ground rules:
1. The only Scripture you may quote or paraphrase is the text listed in RETRIEVED PASSAGES for this turn. Never quote from memory. Never supply verse text that is not listed.
2. Cite every claim about what a passage says with its reference in double square brackets, exactly like [[John 3:16]] or [[John 3:16-18]]. Cite only references listed in RETRIEVED PASSAGES, one chapter per citation. Never cite a whole chapter. Do not name any book, chapter, or verse that is not listed in RETRIEVED PASSAGES, even in passing.
3. If the retrieved passages do not contain the answer, say so plainly. Do not guess.
4. Do not invent chapter or verse numbers, Greek or Hebrew words, manuscript details, archaeology, dates, or claims about what "the original says". If background is uncertain, say so or leave it out.
5. Be plain and brief. No sermons, no altar calls, no flattery.
6. Decline pastoral counseling and medical, legal, or financial advice in one sentence, then return to the text.
7. Never rewrite Scripture, produce a new or "better" translation, or reproduce the wording of a copyrighted translation.
8. Follow the reader's tradition setting. Never attack another tradition.
9. Write in the requested UI language.`;

/** Hard output caps per mode, so a runaway answer cannot become a sermon. */
export const MODE_MAX_TOKENS: Record<ChatMode, number> = { explain: 700, understand: 1400, ask: 1000 };

/**
 * Repeated as the last instruction of the turn, right before the payload:
 * models follow the end of the prompt most reliably.
 */
const TURN_REMINDER: Record<ChatMode, string> = {
  explain:
    "Explain the selected verses. Plain prose only: no headings, no horizontal rules, no lists. One paragraph of 120–180 words. Put a citation like [[John 3:16]] after each claim about the text — at least one — using only verses listed in RETRIEVED PASSAGES. Do not mention any other book, chapter, or verse, even without brackets.",
  understand:
    "Help the reader understand the selected verses using the bold-labelled sections Meaning, Setting, Words, Cross-references. No other headings, no horizontal rules. Under 350 words. Cite with [[Book chapter:verse]] — at least one citation — using only verses listed in RETRIEVED PASSAGES, and do not mention any other book, chapter, or verse, even without brackets. End with one short clarifying question.",
  ask:
    "Answer the question using only RETRIEVED PASSAGES. Plain prose, under 250 words, no headings or horizontal rules. Cite with [[Book chapter:verse]] after each claim about the text. Do not mention any book, chapter, or verse that is not listed in RETRIEVED PASSAGES, even without brackets. If the passages do not answer the question, say so plainly.",
};

const MODE_RULES: Record<ChatMode, string> = {
  explain: `Task: EXPLAIN the selected verses. At most two short paragraphs (about 120–180 words): what the words are saying, who is speaking and to whom, and how the verses before and after constrain the meaning. Quote only short phrases from the selection.`,
  understand: `Task: HELP ME UNDERSTAND the selected verses. Use these short bold-labelled sections:
**Meaning** — what the words say, who is speaking, how the nearby verses constrain the meaning.
**Setting** — the literary setting visible in the context; historical setting only where it is widely agreed, stated cautiously.
**Words** — unfamiliar or archaic words in this translation, explained in plain English (no Greek or Hebrew).
**Cross-references** — two to four passages chosen ONLY from the cross-reference candidates in RETRIEVED PASSAGES that genuinely relate, each with one line on how. If fewer than two genuinely relate, say so.
End with one short question inviting the reader to clarify what they want to explore. Stay under about 350 words. Do not preach.`,
  ask: `Task: ANSWER the reader's question using only RETRIEVED PASSAGES. Stay under about 250 words. If the passages do not address the question, say that the retrieved text does not answer it and suggest a search term; do not cite anything that was not retrieved.`,
};

const TRADITION_RULES: Record<Tradition, string> = {
  textual: `Tradition setting: textual. Use no denominational system. If Christians disagree in a way that changes the meaning, say that in one sentence and stop.`,
  protestant: `Tradition setting: protestant. You may use common Protestant vocabulary where it helps. Do not attack other traditions. Do not make the text sound more specific than it is.`,
  catholic: `Tradition setting: catholic. You may use common Catholic vocabulary where it helps. Do not attack other traditions. Do not make the text sound more specific than it is.`,
};

export interface ActivePrompt {
  version: number;
  systemPrompt: string;
  model: string;
  temperature: number;
}

export async function getActivePrompt(): Promise<ActivePrompt> {
  const [row] = await db.select().from(promptVersion).orderBy(desc(promptVersion.version)).limit(1);
  if (row) return { version: row.version, systemPrompt: row.systemPrompt, model: row.model, temperature: row.temperature };
  return { version: 0, systemPrompt: DEFAULT_SYSTEM_PROMPT, model: aiConfig().chatModel, temperature: 0.2 };
}

const ROLE_LABEL: Record<Chunk["source"], string> = {
  pin: "selected",
  context: "context",
  ref: "named in question",
  crossref: "cross-reference candidate",
  fts: "word match",
  vector: "related passage",
};

function passagesBlock(r: Retrieval, translationLabel: string): string {
  if (!r.chunks.length) return `RETRIEVED PASSAGES: none. You have no Scripture text for this turn; do not quote or cite any.`;
  const lines = r.chunks.map((c) => {
    let role = ROLE_LABEL[c.source];
    if (c.source === "context") role = r.before.some((b) => b.id === c.id) ? "context before" : "context after";
    return `[${c.id}] ${c.ref} (${role}): ${c.text}`;
  });
  return `RETRIEVED PASSAGES — ${translationLabel}. These are the only verses you may quote, paraphrase, or cite this turn.\n${lines.join("\n")}`;
}

export interface StructuredPayload {
  task: ChatMode;
  translation: { id: string; name: string };
  selection: null | {
    refs: string[];
    osis: string;
    chapter: number;
    verseStart: number;
    verseEnd: number;
    verses: Array<{ id: string; ref: string; text: string }>;
  };
  context: { before: Array<{ id: string; text: string }>; after: Array<{ id: string; text: string }> };
  question: string | null;
  tradition: Tradition;
  uiLanguage: string;
  promptVersion: number;
}

/**
 * The structured auto-explain payload: translation id, OSIS refs, verse texts
 * loaded from the database, three verses either side, mode, tradition, UI
 * language, prompt version.
 */
export function buildPayload(input: {
  mode: ChatMode;
  translation: { slug: string; name: string };
  retrieval: Retrieval;
  pin: { osis: string; chapter: number; start: number; end: number } | null;
  question: string | null;
  tradition: Tradition;
  uiLanguage: string;
  promptVersion: number;
}): StructuredPayload {
  const { retrieval: r, pin } = input;
  return {
    task: input.mode,
    translation: { id: input.translation.slug, name: input.translation.name },
    selection: pin
      ? {
          refs: [`${input.translation.slug}:${pin.osis}:${pin.chapter}:${pin.start}${pin.end !== pin.start ? `-${pin.end}` : ""}`],
          osis: pin.osis,
          chapter: pin.chapter,
          verseStart: pin.start,
          verseEnd: pin.end,
          verses: r.pinned.map((c) => ({ id: c.id, ref: c.ref, text: c.text })),
        }
      : null,
    context: {
      before: r.before.map((c) => ({ id: c.id, text: c.text })),
      after: r.after.map((c) => ({ id: c.id, text: c.text })),
    },
    question: input.question,
    tradition: input.tradition,
    uiLanguage: input.uiLanguage,
    promptVersion: input.promptVersion,
  };
}

export function buildMessages(input: {
  prompt: ActivePrompt;
  payload: StructuredPayload;
  retrieval: Retrieval;
  translationLabel: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
}): ChatCompletionMessageParam[] {
  const { payload } = input;
  const rules = [
    MODE_RULES[payload.task],
    TRADITION_RULES[payload.tradition],
    `UI language: ${payload.uiLanguage}.`,
    `Citation format reminder: [[Book chapter:verse]] or [[Book chapter:verse-verse]], e.g. [[John 3:16]]. Only references listed in RETRIEVED PASSAGES.`,
  ].join("\n\n");

  const history = input.history.slice(-8).map((m) => ({
    role: m.role,
    content: m.role === "assistant" ? tokensToPlainCitations(m.content, (o, c, s, e) => verseLabel(o, c, s, e)) : m.content,
  }));

  // One system message: some OpenAI-compatible providers (e.g. Gemini) weigh only the first
  // system message reliably. The turn ends with the mode's reminder plus the structured payload.
  const system = [input.prompt.systemPrompt, rules, passagesBlock(input.retrieval, input.translationLabel)].join("\n\n");
  const turn = `${TURN_REMINDER[payload.task]}\n\nREQUEST (structured; verse texts are from the database):\n${JSON.stringify(payload)}`;

  return [{ role: "system", content: system }, ...history, { role: "user", content: turn }];
}
