"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AskMode, PinnedSelection } from "./widget-store";
import { widgetStore } from "./widget-store";

export interface AllowedRef {
  id: string;
  label: string;
  href: string;
}

export interface CrisisNoticeData {
  title: string;
  body: string;
  lines: string[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode: AskMode | "ask";
  status: "streaming" | "done" | "error" | "notice";
  /** Refs this turn may render as chips (retrieval set + pin). Anything else is dropped. */
  allowed: AllowedRef[];
  pinLabel?: string;
  crisis?: CrisisNoticeData;
  error?: string;
  retryable?: boolean;
  cached?: boolean;
  ungrounded?: boolean;
}

interface SendInput {
  mode: AskMode | "ask";
  pin: PinnedSelection | null;
  message?: string;
  translation: string;
}

type ServerEvent =
  | { type: "meta"; threadId: string | null; cached: boolean; pin: null | { verses: Array<{ number: number; text: string }> }; allowed: AllowedRef[] }
  | { type: "delta"; text: string }
  | { type: "done"; threadId: string | null; content: string; citations: string[]; grounded: boolean; replaced: boolean }
  | { type: "notice"; kind: "crisis"; threadId: string | null; notice: CrisisNoticeData }
  | { type: "notice"; kind: "refusal"; threadId: string | null; content: string }
  | { type: "error"; message: string; retryable: boolean };

const SESSION_KEY = "lumen:widget";
let idSeq = 0;
const newId = () => `m${Date.now().toString(36)}${(idSeq++).toString(36)}`;

function readTradition(): string | undefined {
  try {
    return localStorage.getItem("lumen:tradition") ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * Streams /api/chat. Signed-in threads persist on the server; signed-out
 * threads live in sessionStorage for this browser session only.
 */
export function useChat(signedIn: boolean) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const lastInput = useRef<SendInput | null>(null);
  const restored = useRef(false);

  // Signed-out: restore this session's thread.
  useEffect(() => {
    if (signedIn || restored.current) return;
    restored.current = true;
    try {
      const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "null");
      if (Array.isArray(saved?.messages)) {
        setMessages(saved.messages.filter((m: ChatMessage) => m.status === "done" || m.status === "notice"));
      }
    } catch {}
  }, [signedIn]);

  useEffect(() => {
    if (signedIn) return;
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ messages: messages.filter((m) => m.status !== "streaming") }));
    } catch {}
  }, [messages, signedIn]);

  const patchLast = useCallback((fn: (m: ChatMessage) => ChatMessage) => {
    setMessages((ms) => (ms.length ? [...ms.slice(0, -1), fn(ms[ms.length - 1])] : ms));
  }, []);

  const send = useCallback(
    async (input: SendInput) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      lastInput.current = input;
      setBusy(true);

      const userText = input.message ?? `${input.mode === "explain" ? "Explain" : "Help me understand"} ${input.pin?.label ?? ""}`;
      const history = signedIn
        ? undefined
        : messages
            .filter((m) => m.status === "done")
            .slice(-10)
            .map((m) => ({ role: m.role, content: m.content.slice(0, 8000) }));

      setMessages((ms) => [
        ...ms,
        { id: newId(), role: "user", content: userText, mode: input.mode, status: "done", allowed: [], pinLabel: input.pin?.label },
        { id: newId(), role: "assistant", content: "", mode: input.mode, status: "streaming", allowed: [] },
      ]);

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            threadId: signedIn ? threadId : null,
            mode: input.mode,
            translation: input.pin?.translation ?? input.translation,
            selection: input.pin ? { osis: input.pin.osis, chapter: input.pin.chapter, start: input.pin.start, end: input.pin.end } : null,
            message: input.message ?? null,
            history,
            tradition: signedIn ? undefined : readTradition(),
            uiLanguage: "en",
          }),
        });

        if (!res.ok || !res.body) {
          const j = (await res.json().catch(() => null)) as { error?: string } | null;
          patchLast((m) => ({
            ...m,
            status: "error",
            error: j?.error ?? "The study aid is unavailable right now.",
            retryable: res.status >= 500 || res.status === 429,
          }));
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let nl: number;
          while ((nl = buffer.indexOf("\n")) >= 0) {
            const line = buffer.slice(0, nl).trim();
            buffer = buffer.slice(nl + 1);
            if (!line) continue;
            const event = JSON.parse(line) as ServerEvent;
            switch (event.type) {
              case "meta":
                if (event.threadId) setThreadId(event.threadId);
                patchLast((m) => ({ ...m, allowed: event.allowed, cached: event.cached }));
                // Replace the pinned text with the exact database text the server used.
                if (input.pin && event.pin) widgetStore.setPin({ ...input.pin, verses: event.pin.verses });
                break;
              case "delta":
                patchLast((m) => ({ ...m, content: m.content + event.text }));
                break;
              case "done":
                if (event.threadId) setThreadId(event.threadId);
                patchLast((m) => ({ ...m, content: event.content, status: "done", ungrounded: event.replaced }));
                break;
              case "notice":
                if (event.threadId) setThreadId(event.threadId);
                patchLast((m) =>
                  event.kind === "crisis"
                    ? { ...m, status: "notice", content: event.notice.body, crisis: event.notice }
                    : { ...m, status: "done", content: event.content },
                );
                break;
              case "error":
                patchLast((m) => ({ ...m, status: "error", error: event.message, retryable: event.retryable }));
                break;
            }
          }
        }
        patchLast((m) => (m.status === "streaming" ? { ...m, status: "error", error: "The answer was cut off.", retryable: true } : m));
      } catch (err) {
        if ((err as Error).name === "AbortError") {
          patchLast((m) => (m.status === "streaming" ? { ...m, status: "error", error: "Stopped.", retryable: true } : m));
        } else {
          patchLast((m) => ({ ...m, status: "error", error: "Network problem. Check your connection.", retryable: true }));
        }
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setBusy(false);
      }
    },
    [messages, patchLast, signedIn, threadId],
  );

  /** Retry the last turn: never a canned fallback, always a real new request. */
  const retry = useCallback(() => {
    if (!lastInput.current) return;
    setMessages((ms) => ms.slice(0, -2));
    const input = lastInput.current;
    setTimeout(() => void send(input), 0);
  }, [send]);

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    setMessages([]);
    setThreadId(null);
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {}
  }, []);

  const load = useCallback((id: string, loaded: ChatMessage[]) => {
    abortRef.current?.abort();
    setThreadId(id);
    setMessages(loaded);
  }, []);

  return { messages, threadId, busy, send, retry, stop, reset, load };
}
