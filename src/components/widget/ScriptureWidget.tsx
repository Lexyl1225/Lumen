"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpenTextIcon, HistoryIcon, MessageCircleIcon, PlusIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useMediaQuery } from "@/components/reader/use-media-query";
import { parseVerseId, readHref, verseLabel } from "@/lib/verse-id";
import { cn } from "@/lib/utils";
import { Composer } from "./Composer";
import { Thread } from "./Thread";
import { useChat, type ChatMessage } from "./use-chat";
import { useWidgetState, widgetStore } from "./widget-store";

interface ThreadSummary {
  id: string;
  title: string;
  updatedAt: string;
}

interface LoadedThread {
  id: string;
  messages: Array<{ id: string; role: "user" | "assistant"; content: string; mode: ChatMessage["mode"]; citations: string[] | null }>;
}

function allowedFromIds(ids: string[] | null) {
  return (ids ?? []).flatMap((id) => {
    const v = parseVerseId(id);
    return v ? [{ id, label: verseLabel(v.osis, v.chapter, v.verse), href: readHref(v.translation, v.osis, v.chapter, v.verse) }] : [];
  });
}

/**
 * The single floating study widget. Collapsed to a quiet "Ask Lumen" control;
 * a bottom sheet on small screens and a right dock on wide screens.
 */
export function ScriptureWidget({ signedIn, aiEnabled }: { signedIn: boolean; aiEnabled: boolean }) {
  const w = useWidgetState();
  const chat = useChat(signedIn);
  const pathname = usePathname();
  const isWide = useMediaQuery("(min-width: 1024px)", true);
  const panelRef = useRef<HTMLElement>(null);
  const queryClient = useQueryClient();
  const [showHistory, setShowHistory] = useState(false);
  const routeTranslation = /^\/read\/([a-z0-9-]+)\//.exec(pathname)?.[1] ?? "kjv";
  const { send, load } = chat;

  // Explain / Help me understand from the reader: open (or focus), pin, start streaming.
  useEffect(() => {
    const req = w.request;
    if (!req) return;
    widgetStore.consumeRequest(req.id);
    setShowHistory(false);
    panelRef.current?.focus({ preventScroll: true });
    if (aiEnabled) void send({ mode: req.mode, pin: req.pin, translation: req.pin.translation });
  }, [w.request, aiEnabled, send]);

  const threads = useQuery({
    queryKey: ["threads"],
    enabled: signedIn && showHistory,
    queryFn: async () => {
      const res = await fetch("/api/chat/threads");
      if (!res.ok) throw new Error("Could not load history.");
      return ((await res.json()) as { threads: ThreadSummary[] }).threads;
    },
  });

  const openThread = useQuery({
    queryKey: ["thread", w.openThreadId],
    enabled: signedIn && Boolean(w.openThreadId),
    queryFn: async () => {
      const res = await fetch(`/api/chat/threads/${w.openThreadId}`);
      if (!res.ok) throw new Error("Could not open that thread.");
      return (await res.json()) as LoadedThread;
    },
  });

  useEffect(() => {
    const data = openThread.data;
    if (!data) return;
    load(
      data.id,
      data.messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        mode: m.mode,
        status: "done" as const,
        allowed: allowedFromIds(m.citations),
      })),
    );
    widgetStore.clearPin();
    widgetStore.consumeOpenThread();
    setShowHistory(false);
  }, [openThread.data, load]);

  useEffect(() => {
    if (chat.threadId && signedIn) void queryClient.invalidateQueries({ queryKey: ["threads"] });
  }, [chat.threadId, signedIn, queryClient]);

  // Layout: dock on wide screens (content shifts left), bottom sheet below 1024px.
  useEffect(() => {
    document.body.dataset.widgetOpen = w.open ? "true" : "false";
    document.documentElement.style.setProperty("--widget-offset", w.open && !isWide ? "62dvh" : "0px");
    return () => {
      document.documentElement.style.setProperty("--widget-offset", "0px");
    };
  }, [w.open, isWide]);

  if (!w.open) {
    return (
      <button
        type="button"
        onClick={widgetStore.open}
        className="fixed right-4 z-40 inline-flex min-h-11 items-center gap-2 rounded-full border border-rule bg-surface px-4 text-sm font-semibold text-ink shadow-soft hover:bg-surface-2"
        style={{ bottom: "calc(var(--toolbar-height) + max(1rem, env(safe-area-inset-bottom)))" }}
      >
        <MessageCircleIcon className="size-4 text-accent" aria-hidden />
        Ask Lumen
      </button>
    );
  }

  const pin = w.pin;

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      aria-label="Ask Lumen study aid"
      className={cn(
        "fixed z-50 flex flex-col border-rule bg-surface text-ink shadow-soft outline-none",
        isWide ? "bottom-0 right-0 top-14 w-[26rem] border-l" : "inset-x-0 bottom-0 h-[62dvh] rounded-t-xl border-t",
      )}
    >
      <header className="flex items-center gap-1 border-b border-rule px-3 py-1">
        <h2 className="mr-auto font-serif text-lg font-semibold">Ask Lumen</h2>
        {signedIn ? (
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            aria-pressed={showHistory}
            className="inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-ink"
          >
            <HistoryIcon className="size-4" aria-hidden />
            <span className="sr-only">Past conversations</span>
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => {
            chat.reset();
            widgetStore.clearPin();
            setShowHistory(false);
          }}
          className="inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-ink"
        >
          <PlusIcon className="size-4" aria-hidden />
          <span className="sr-only">Start a new conversation</span>
        </button>
        <button
          type="button"
          onClick={widgetStore.close}
          className="inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-ink"
        >
          <XIcon className="size-4" aria-hidden />
          <span className="sr-only">Collapse Ask Lumen</span>
        </button>
      </header>

      <p className="border-b border-rule px-4 py-1.5 text-xs text-muted">
        A study aid, not a pastor, doctor, or a replacement for the text.
        {!signedIn ? " Signed out: this conversation lasts for this browser session only." : ""}
      </p>

      {pin ? (
        <section aria-label="Pinned selection" className="border-b border-rule bg-bg px-4 py-2">
          <div className="flex items-center justify-between gap-2">
            <Link href={readHref(pin.translation, pin.osis, pin.chapter, pin.start, pin.end)} className="text-sm font-semibold text-accent">
              <BookOpenTextIcon className="mr-1 inline size-4 align-[-2px]" aria-hidden />
              {pin.label} · {pin.translationName}
            </Link>
            <button
              type="button"
              onClick={widgetStore.clearPin}
              className="inline-flex min-h-11 items-center rounded-md px-2 text-xs text-muted hover:bg-surface-2 hover:text-ink"
            >
              Clear pin
            </button>
          </div>
          <p className="max-h-24 overflow-y-auto font-serif text-[0.95rem] leading-relaxed text-ink-soft">
            {pin.verses.map((v) => (
              <span key={v.number}>
                {pin.verses.length > 1 ? <sup className="mr-0.5 font-sans text-[0.65em] text-faint">{v.number}</sup> : null}
                {v.text}{" "}
              </span>
            ))}
          </p>
        </section>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {showHistory ? (
          <nav aria-label="Past conversations">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted">Recent conversations</h3>
            {threads.isLoading ? <p className="text-sm text-muted">Loading…</p> : null}
            {threads.error ? <p className="text-sm text-danger">{(threads.error as Error).message}</p> : null}
            {threads.data?.length === 0 ? <p className="text-sm text-muted">No saved conversations yet.</p> : null}
            <ul className="flex flex-col">
              {threads.data?.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => widgetStore.openThread(t.id)}
                    className="flex min-h-11 w-full flex-col items-start justify-center rounded-md px-2 py-1 text-left hover:bg-surface-2"
                  >
                    <span className="line-clamp-1 text-sm font-medium">{t.title}</span>
                    <span className="text-xs text-muted">{new Date(t.updatedAt).toLocaleString()}</span>
                  </button>
                </li>
              ))}
            </ul>
            <Link href="/dashboard/history" className="mt-3 inline-block text-sm text-muted underline underline-offset-2">
              All history
            </Link>
          </nav>
        ) : chat.messages.length ? (
          <Thread messages={chat.messages} onRetry={chat.retry} busy={chat.busy} />
        ) : (
          <div className="text-[0.95rem] text-ink-soft">
            {aiEnabled ? (
              <>
                <p>Select a verse in the reader and choose <strong>Explain</strong> or <strong>Help me understand</strong>.</p>
                <p className="mt-2">Or ask a question about a passage, like “What is John 3:16 saying about belief?”</p>
                <p className="mt-2 text-sm text-muted">Answers quote only the text retrieved from this site’s public-domain Bibles, with citations you can open.</p>
              </>
            ) : (
              <p>The study aid isn’t configured on this server yet. Reading, search, notes, and progress all work without it.</p>
            )}
          </div>
        )}
      </div>

      <div className="border-t border-rule px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <Composer
          busy={chat.busy}
          disabled={!aiEnabled}
          onStop={chat.stop}
          placeholder={pin ? `Ask about ${pin.label}…` : "Ask about a passage…"}
          onSend={(message) => {
            setShowHistory(false);
            void chat.send({ mode: "ask", pin, message, translation: pin?.translation ?? routeTranslation });
          }}
        />
      </div>
    </aside>
  );
}
