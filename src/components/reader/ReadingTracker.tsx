"use client";

import { useEffect, useRef } from "react";
import { recordReadingTime, saveReadingPosition, startReadingSession } from "@/server/progress/actions";

export const RESUME_STORAGE_KEY = "lumen:resume";
const BEAT_SECONDS = 30;

function currentPosition(): { verse: number; scroll: number } {
  const verses = document.querySelectorAll<HTMLElement>("button[data-verse]");
  let verse = 1;
  for (const el of verses) {
    if (el.getBoundingClientRect().bottom > 80) {
      verse = Number(el.dataset.verse);
      break;
    }
  }
  const max = document.documentElement.scrollHeight - window.innerHeight;
  return { verse, scroll: max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0 };
}

/**
 * Remembers where the reader is (account or localStorage) and records dwell
 * time only while the page is visible. The server caps each session at 2 hours.
 */
export function ReadingTracker({
  translation,
  osis,
  chapter,
  signedIn,
  restoreScroll,
}: {
  translation: string;
  osis: string;
  chapter: number;
  signedIn: boolean;
  restoreScroll: number | null;
}) {
  const sessionId = useRef<string | null>(null);
  const pendingSeconds = useRef(0);

  // Restore the exact scroll offset when arriving from "Continue reading".
  useEffect(() => {
    if (restoreScroll == null || window.location.hash) return;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo({ top: restoreScroll * max });
  }, [restoreScroll]);

  // Resume position.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const save = () => {
      const pos = currentPosition();
      try {
        localStorage.setItem(RESUME_STORAGE_KEY, JSON.stringify({ translation, osis, chapter, ...pos, at: Date.now() }));
      } catch {}
      if (signedIn) void saveReadingPosition({ translation, osis, chapter, ...pos });
    };
    const onScroll = () => {
      clearTimeout(timer);
      timer = setTimeout(save, 2500);
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") save();
    };
    save();
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onHide);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [translation, osis, chapter, signedIn]);

  // Dwell time: counted only while the document is visible.
  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    let sinceBeat = 0;

    const flush = async () => {
      const seconds = Math.min(60, Math.round(pendingSeconds.current));
      if (!sessionId.current || seconds < 1) return;
      pendingSeconds.current -= seconds;
      await recordReadingTime({ sessionId: sessionId.current, seconds });
    };
    const ensureSession = async () => {
      if (sessionId.current || document.visibilityState !== "visible") return;
      const r = await startReadingSession({ translation, osis, chapter });
      if (!cancelled && r.ok) sessionId.current = r.data.sessionId;
    };

    void ensureSession();
    const tick = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      pendingSeconds.current += 1;
      sinceBeat += 1;
      if (sinceBeat >= BEAT_SECONDS) {
        sinceBeat = 0;
        void ensureSession().then(flush);
      }
    }, 1000);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") void flush();
      else void ensureSession();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisibility);
      void flush();
    };
  }, [translation, osis, chapter, signedIn]);

  return null;
}
