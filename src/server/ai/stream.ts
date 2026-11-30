import "server-only";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { chatMessage, chatThread, type ChatMode, type Tradition } from "@/db/schema";
import { validateRef } from "@/lib/reference-parser";
import { readHref, verseLabel } from "@/lib/verse-id";
import type { SessionUser } from "../auth";
import { getChapterMap, getTranslation } from "../bible/queries";
import { osisId, chapterNo, translationSlug, tradition as traditionSchema, uiLanguage, verseNo } from "../validation";
import { getCachedExplanation, putCachedExplanation, type CacheKey } from "./cache";
import { aiConfig, aiEnabled, getAI } from "./client";
import {
  CitationStreamFilter,
  CRISIS_NOTICE,
  detectCrisis,
  detectRefusal,
  finalizeAnswer,
  REFUSAL_MESSAGES,
  revalidateTokens,
} from "./guardrails";
import { checkAiLimit, logUsage } from "./limits";
import { buildMessages, buildPayload, getActivePrompt, MODE_MAX_TOKENS } from "./prompt";
import { normalizeQuestion, retrievalRecord, retrieve } from "./retrieve";

export const chatRequestSchema = z
  .object({
    threadId: z.uuid().nullish(),
    mode: z.enum(["explain", "understand", "ask"]),
    translation: translationSlug,
    selection: z
      .object({ osis: osisId, chapter: chapterNo, start: verseNo, end: verseNo })
      .refine((s) => s.end >= s.start && s.end - s.start < 60, "Select at most 60 verses.")
      .nullish(),
    message: z.string().trim().max(2000).nullish(),
    /** Signed-out readers only: their session-scoped thread, kept in the browser. */
    history: z
      .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(8000) }))
      .max(12)
      .optional(),
    /** Signed-out readers only; signed-in readers use their profile setting. */
    tradition: traditionSchema.optional(),
    uiLanguage: uiLanguage.default("en"),
  })
  .refine((r) => r.mode === "ask" || r.selection, { message: "Explain needs a verse selection." })
  .refine((r) => r.mode !== "ask" || (r.message && r.message.length > 0), { message: "Type a question first." });

export type ChatRequest = z.infer<typeof chatRequestSchema>;

/** One NDJSON line per event. */
export type ChatEvent =
  | {
      type: "meta";
      threadId: string | null;
      persisted: boolean;
      mode: ChatMode;
      promptVersion: number;
      cached: boolean;
      pin: null | { label: string; translation: string; href: string; verses: Array<{ number: number; text: string }> };
      allowed: Array<{ id: string; label: string; href: string }>;
    }
  | { type: "delta"; text: string }
  | { type: "done"; threadId: string | null; content: string; citations: string[]; grounded: boolean; replaced: boolean }
  | { type: "notice"; kind: "crisis"; threadId: string | null; notice: typeof CRISIS_NOTICE }
  | { type: "notice"; kind: "refusal"; threadId: string | null; content: string }
  | { type: "error"; message: string; retryable: boolean };

export interface ChatContext {
  user: SessionUser | null;
  ipHash: string;
  signal: AbortSignal;
}

function jsonError(status: number, message: string, extra?: Record<string, string>) {
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store", ...extra } });
}

function threadTitle(pinLabel: string | null, question: string | null, mode: ChatMode): string {
  if (question) return question.length > 70 ? `${question.slice(0, 67)}…` : question;
  return `${mode === "explain" ? "Explain" : "Understand"} ${pinLabel}`;
}

async function ensureThread(user: SessionUser, threadId: string | null, title: string, translation: string, flag?: string) {
  if (threadId) {
    if (flag) {
      await db.update(chatThread).set({ flagged: true, flagReason: flag }).where(eq(chatThread.id, threadId));
    }
    return threadId;
  }
  const [row] = await db
    .insert(chatThread)
    .values({ userId: user.id, title, translationId: translation, flagged: Boolean(flag), flagReason: flag ?? null })
    .returning({ id: chatThread.id });
  return row.id;
}

async function persistTurn(input: {
  user: SessionUser;
  threadId: string | null;
  title: string;
  translation: string;
  mode: ChatMode;
  pinRef: string | null;
  userText: string;
  assistant: Omit<typeof chatMessage.$inferInsert, "threadId" | "role" | "mode" | "pinRef">;
  flag?: string;
}): Promise<string> {
  const id = await ensureThread(input.user, input.threadId, input.title, input.translation, input.flag);
  await db.insert(chatMessage).values([
    { threadId: id, role: "user", content: input.userText, mode: input.mode, pinRef: input.pinRef, flagged: Boolean(input.flag) },
    { threadId: id, role: "assistant", mode: input.mode, pinRef: input.pinRef, ...input.assistant },
  ]);
  await db.update(chatThread).set({ updatedAt: new Date() }).where(eq(chatThread.id, id));
  return id;
}

async function loadHistory(threadId: string) {
  const rows = await db
    .select({ role: chatMessage.role, content: chatMessage.content })
    .from(chatMessage)
    .where(eq(chatMessage.threadId, threadId))
    .orderBy(desc(chatMessage.createdAt))
    .limit(8);
  return rows.reverse();
}

export async function handleChat(req: ChatRequest, ctx: ChatContext): Promise<Response> {
  const started = Date.now();
  if (!aiEnabled()) return jsonError(503, "The study aid is not configured on this server yet.");

  const translation = await getTranslation(req.translation);
  if (!translation) return jsonError(404, "Unknown translation.");
  const chapterMap = await getChapterMap(translation.slug);

  const sel = req.selection ?? null;
  if (sel) {
    const checked = validateRef(
      { osis: sel.osis, chapter: sel.chapter, verseStart: sel.start, chapterEnd: sel.chapter, verseEnd: sel.end },
      chapterMap,
    );
    if ("reason" in checked) return jsonError(400, checked.message);
  }

  const { user } = ctx;
  let threadId: string | null = null;
  if (user && req.threadId) {
    const [owned] = await db
      .select({ id: chatThread.id })
      .from(chatThread)
      .where(and(eq(chatThread.id, req.threadId), eq(chatThread.userId, user.id), isNull(chatThread.hiddenAt)));
    if (!owned) return jsonError(404, "Thread not found.");
    threadId = owned.id;
  }

  const tradition: Tradition = user?.tradition ?? req.tradition ?? "textual";
  const lang = user?.uiLanguage ?? req.uiLanguage;
  const question = req.message ? normalizeQuestion(req.message) : null;
  const pinLabel = sel ? verseLabel(sel.osis, sel.chapter, sel.start, sel.end) : null;
  const pinRef = sel ? `${translation.slug}:${sel.osis}:${sel.chapter}:${sel.start}${sel.end !== sel.start ? `-${sel.end}` : ""}` : null;
  const userText = question ?? `${req.mode === "explain" ? "Explain" : "Help me understand"} ${pinLabel}`;
  const title = threadTitle(pinLabel, question, req.mode);
  const usageBase = { userId: user?.id ?? null, ipHash: ctx.ipHash, kind: "chat" as const, mode: req.mode };

  const encoder = new TextEncoder();
  const respond = (run: (send: (e: ChatEvent) => void) => Promise<void>) =>
    new Response(
      new ReadableStream<Uint8Array>({
        async start(controller) {
          const send = (e: ChatEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
          try {
            await run(send);
          } catch (err) {
            if (!ctx.signal.aborted) {
              console.error("[chat]", err);
              const providerStatus = (err as { status?: number }).status;
              send(
                providerStatus === 429
                  ? { type: "error", message: "The study aid has reached its AI provider’s usage limit. Please try again later.", retryable: true }
                  : { type: "error", message: "The study aid could not finish this answer.", retryable: true },
              );
              await logUsage({ ...usageBase, status: "error", latencyMs: Date.now() - started });
            }
          } finally {
            controller.close();
          }
        },
      }),
      {
        headers: {
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Accel-Buffering": "no",
        },
      },
    );

  // ── Safety first. A crisis notice never calls the model and is never rate-limited. ──
  if (question && detectCrisis(question)) {
    return respond(async (send) => {
      let id = threadId;
      if (user) {
        id = await persistTurn({
          user, threadId, title, translation: translation.slug, mode: req.mode, pinRef, userText,
          assistant: { content: `${CRISIS_NOTICE.title}\n\n${CRISIS_NOTICE.body}\n\n${CRISIS_NOTICE.lines.join("\n")}`, flagged: true },
          flag: "crisis",
        });
      }
      send({ type: "notice", kind: "crisis", threadId: id, notice: CRISIS_NOTICE });
      await logUsage({ ...usageBase, status: "crisis" });
    });
  }

  const refusal = question ? detectRefusal(question) : null;
  if (refusal) {
    return respond(async (send) => {
      let id = threadId;
      if (user) {
        id = await persistTurn({
          user, threadId, title, translation: translation.slug, mode: req.mode, pinRef, userText,
          assistant: { content: REFUSAL_MESSAGES[refusal] },
        });
      }
      send({ type: "notice", kind: "refusal", threadId: id, content: REFUSAL_MESSAGES[refusal] });
      await logUsage({ ...usageBase, status: "refused" });
    });
  }

  const limit = await checkAiLimit({ userId: user?.id ?? null, ipHash: ctx.ipHash, kind: "chat" });
  if (!limit.ok) {
    await logUsage({ ...usageBase, status: "rate_limited" });
    return jsonError(429, limit.message, { "Retry-After": String(limit.retryAfterSeconds) });
  }

  return respond(async (send) => {
    const prompt = await getActivePrompt();
    const history = threadId ? await loadHistory(threadId) : user ? [] : (req.history ?? []);

    const cacheKey: CacheKey | null =
      sel && !question && req.mode !== "ask" && history.length === 0
        ? {
            translationId: translation.slug,
            startRef: `${sel.osis}:${sel.chapter}:${sel.start}`,
            endRef: `${sel.osis}:${sel.chapter}:${sel.end}`,
            mode: req.mode,
            tradition,
            uiLanguage: lang,
            promptVersion: prompt.version,
          }
        : null;

    const retrieval = await retrieve({ translation: translation.slug, mode: req.mode, pin: sel, question });
    const meta = (cached: boolean): ChatEvent => ({
      type: "meta",
      threadId,
      persisted: Boolean(user),
      mode: req.mode,
      promptVersion: prompt.version,
      cached,
      pin: sel
        ? {
            label: pinLabel!,
            translation: translation.shortName,
            href: readHref(translation.slug, sel.osis, sel.chapter, sel.start, sel.end),
            verses: retrieval.pinned.map((c) => ({ number: c.number, text: c.text })),
          }
        : null,
      allowed: retrieval.chunks.map((c) => ({
        id: c.id,
        label: c.ref,
        href: readHref(c.translation, c.osis, c.chapter, c.number),
      })),
    });

    // ── Cache: served only when translation, refs, mode, tradition, language and prompt version all match. ──
    const hit = cacheKey ? await getCachedExplanation(cacheKey) : null;
    if (hit) {
      const allowedForHit = new Set([...hit.retrieval.map((r) => r.id), ...retrieval.allowed]);
      const { content, citations } = revalidateTokens(hit.content, allowedForHit);
      const cachedMeta = meta(true);
      if (cachedMeta.type === "meta") {
        const known = new Set(cachedMeta.allowed.map((a) => a.id));
        for (const id of citations) {
          if (known.has(id)) continue;
          const [, osis, ch, v] = id.split(":");
          cachedMeta.allowed.push({ id, label: verseLabel(osis, Number(ch), Number(v)), href: readHref(translation.slug, osis, Number(ch), Number(v)) });
        }
      }
      send(cachedMeta);
      send({ type: "delta", text: content });
      let id = threadId;
      if (user) {
        id = await persistTurn({
          user, threadId, title, translation: translation.slug, mode: req.mode, pinRef, userText,
          assistant: { content, retrieval: hit.retrieval, citations, promptVersion: prompt.version, model: hit.model, cached: true },
        });
      }
      send({ type: "done", threadId: id, content, citations, grounded: true, replaced: false });
      await logUsage({ ...usageBase, status: "cached", model: hit.model, latencyMs: Date.now() - started });
      return;
    }

    send(meta(false));

    const payload = buildPayload({
      mode: req.mode,
      translation: { slug: translation.slug, name: translation.name },
      retrieval,
      pin: sel,
      question,
      tradition,
      uiLanguage: lang,
      promptVersion: prompt.version,
    });
    const messages = buildMessages({
      prompt,
      payload,
      retrieval,
      translationLabel: `${translation.shortName} (${translation.name}, ${translation.year}, ${translation.license})`,
      history,
    });

    const filter = new CitationStreamFilter({
      translation: translation.slug,
      chapterMap: retrieval.chapterMap,
      allowed: retrieval.allowed,
    });

    const ai = getAI();
    const { reasoningEffort } = aiConfig();
    const request = {
      model: prompt.model,
      messages,
      temperature: Math.min(Math.max(prompt.temperature, 0), 0.7),
      // Thinking models count hidden reasoning against max_tokens; leave room above minimal effort.
      max_tokens: MODE_MAX_TOKENS[req.mode] * (reasoningEffort && reasoningEffort !== "none" && reasoningEffort !== "minimal" ? 6 : 1),
      stream: true as const,
      ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
    };
    let completion;
    try {
      completion = await ai.chat.completions.create({ ...request, stream_options: { include_usage: true } }, { signal: ctx.signal });
    } catch (err) {
      // Some OpenAI-compatible servers reject stream_options; retry once without it.
      if ((err as { status?: number }).status !== 400) throw err;
      completion = await ai.chat.completions.create(request, { signal: ctx.signal });
    }

    let streamed = "";
    let usage: { prompt_tokens?: number; completion_tokens?: number } | undefined;
    for await (const part of completion) {
      const delta = part.choices[0]?.delta?.content ?? "";
      if (delta) {
        const safe = filter.push(delta);
        if (safe) {
          streamed += safe;
          send({ type: "delta", text: safe });
        }
      }
      if (part.usage) usage = part.usage;
    }
    const tail = filter.flush();
    if (tail) {
      streamed += tail;
      send({ type: "delta", text: tail });
    }

    const final = finalizeAnswer(streamed, filter);
    const { content, citations } = revalidateTokens(final.content, retrieval.allowed);
    const tokensIn = usage?.prompt_tokens ?? Math.ceil(JSON.stringify(messages).length / 4);
    const tokensOut = usage?.completion_tokens ?? Math.ceil(streamed.length / 4);
    const record = retrievalRecord(retrieval);

    let id = threadId;
    if (user) {
      id = await persistTurn({
        user, threadId, title, translation: translation.slug, mode: req.mode, pinRef, userText,
        assistant: { content, retrieval: record, citations, promptVersion: prompt.version, model: prompt.model, tokensIn, tokensOut },
      });
    }
    send({ type: "done", threadId: id, content, citations, grounded: final.grounded, replaced: final.replaced });

    if (cacheKey && final.grounded && !final.replaced) {
      await putCachedExplanation(cacheKey, { content, citations, retrieval: record, model: prompt.model });
    }
    await logUsage({ ...usageBase, status: "ok", model: prompt.model, tokensIn, tokensOut, latencyMs: Date.now() - started });
  });
}

/** Messages of one of the user's threads, for reopening it in the widget. */
export async function getThreadForUser(userId: string, threadId: string) {
  const [thread] = await db
    .select()
    .from(chatThread)
    .where(and(eq(chatThread.id, threadId), eq(chatThread.userId, userId), isNull(chatThread.hiddenAt)));
  if (!thread) return null;
  const messages = await db
    .select({
      id: chatMessage.id,
      role: chatMessage.role,
      content: chatMessage.content,
      mode: chatMessage.mode,
      pinRef: chatMessage.pinRef,
      citations: chatMessage.citations,
      retrieval: chatMessage.retrieval,
      createdAt: chatMessage.createdAt,
    })
    .from(chatMessage)
    .where(eq(chatMessage.threadId, threadId))
    .orderBy(asc(chatMessage.createdAt));
  return { thread, messages };
}
