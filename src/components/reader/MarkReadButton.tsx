"use client";

import { CheckIcon } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { markChapterRead, unmarkChapterRead } from "@/server/progress/actions";

/** Marking a chapter read is always explicit — opening a chapter never completes it. */
export function MarkReadButton({
  signedIn,
  translation,
  osis,
  chapter,
  label,
  readToday,
  lastReadLabel,
  loginHref,
}: {
  signedIn: boolean;
  translation: string;
  osis: string;
  chapter: number;
  label: string;
  readToday: boolean;
  lastReadLabel: string | null;
  loginHref: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const ref = { translation, osis, chapter };

  if (!signedIn) {
    return (
      <p className="text-sm text-muted">
        <Link href={loginHref} className="font-semibold text-accent underline underline-offset-2">
          Sign in
        </Link>{" "}
        to mark chapters read and keep a streak.
      </p>
    );
  }

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      const r = await fn();
      setError(r.ok ? null : (r.error ?? "Could not save."));
    });

  return (
    <div className="flex flex-col items-center gap-2" aria-live="polite">
      {readToday ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="inline-flex min-h-11 items-center gap-2 rounded-md bg-accent-wash px-4 text-sm font-semibold text-accent">
            <CheckIcon className="size-4" aria-hidden /> {label} marked read today
          </span>
          <Button variant="quiet" size="sm" className="min-h-11" disabled={pending} onClick={() => run(() => unmarkChapterRead({ ...ref, scope: "today" }))}>
            Undo
          </Button>
        </div>
      ) : (
        <Button variant="primary" size="lg" disabled={pending} onClick={() => run(() => markChapterRead(ref))}>
          <CheckIcon aria-hidden /> {pending ? "Saving…" : lastReadLabel ? `Mark ${label} read again` : `Mark ${label} read`}
        </Button>
      )}
      {!readToday && lastReadLabel ? <p className="text-sm text-muted">Last read {lastReadLabel}.</p> : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
    </div>
  );
}
