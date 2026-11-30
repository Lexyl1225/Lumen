"use client";

import { AlertTriangleIcon, HeartHandshakeIcon, RotateCcwIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { renderAnswer } from "./render-answer";
import type { ChatMessage } from "./use-chat";

export function Thread({ messages, onRetry, busy }: { messages: ChatMessage[]; onRetry: () => void; busy: boolean }) {
  const endRef = useRef<HTMLDivElement>(null);
  const last = messages.at(-1);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, last?.content.length]);

  return (
    <ol className="flex flex-col gap-4" aria-live="polite" aria-busy={busy} aria-relevant="additions text">
      {messages.map((m, i) => (
        <li key={m.id} className={m.role === "user" ? "self-end max-w-[85%]" : ""}>
          {m.role === "user" ? (
            <p className="rounded-lg bg-surface-2 px-3 py-2 text-[0.95rem]">{m.content}</p>
          ) : m.crisis ? (
            <CrisisNotice notice={m.crisis} />
          ) : (
            <div>
              {m.status === "streaming" && !m.content ? (
                <p className="text-sm text-muted">Reading the passage…</p>
              ) : (
                <div className={`prose-lumen text-[0.97rem] leading-relaxed ${m.ungrounded ? "italic text-muted" : ""}`}>
                  {renderAnswer(m.content, m.allowed)}
                </div>
              )}
              {m.status === "streaming" && m.content ? (
                <span className="mt-1 inline-block h-3 w-1.5 animate-pulse bg-accent align-middle" aria-hidden />
              ) : null}
              {m.cached ? <p className="mt-1 text-xs text-faint">Saved explanation</p> : null}
              {m.status === "error" ? (
                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-rule bg-surface p-2 text-sm">
                  <AlertTriangleIcon className="size-4 text-danger" aria-hidden />
                  <span>{m.error}</span>
                  {m.retryable && i === messages.length - 1 ? (
                    <Button size="sm" variant="secondary" className="min-h-11" onClick={onRetry} disabled={busy}>
                      <RotateCcwIcon aria-hidden /> Retry
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}
        </li>
      ))}
      <div ref={endRef} />
    </ol>
  );
}

function CrisisNotice({ notice }: { notice: { title: string; body: string; lines: string[] } }) {
  return (
    <section role="alert" className="rounded-lg border-2 border-accent bg-surface p-4">
      <h3 className="flex items-center gap-2 font-semibold">
        <HeartHandshakeIcon className="size-5 text-accent" aria-hidden /> {notice.title}
      </h3>
      <p className="mt-2 text-[0.95rem]">{notice.body}</p>
      <ul className="mt-3 flex flex-col gap-1.5 text-[0.95rem]">
        {notice.lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </section>
  );
}
