"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { parseVerseHash, verseLabel } from "@/lib/verse-id";
import { useWidgetState, widgetStore, type AskMode } from "@/components/widget/widget-store";
import { useMediaQuery } from "./use-media-query";
import { VerseToolbar } from "./VerseToolbar";

export interface SelectionRange {
  start: number;
  end: number;
}

/**
 * Wraps the server-rendered chapter. Tap/click selects a verse; Shift+click
 * (or the toolbar's "Extend" toggle on touch) selects a contiguous range.
 * Selecting never calls the model — only Explain / Help me understand do.
 */
export function ChapterSelection({
  translation,
  translationName,
  osis,
  chapter,
  signedIn,
  aiEnabled,
  children,
}: {
  translation: string;
  translationName: string;
  osis: string;
  chapter: number;
  signedIn: boolean;
  aiEnabled: boolean;
  children: React.ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<SelectionRange | null>(null);
  const [anchor, setAnchor] = useState<number | null>(null);
  const [extendMode, setExtendMode] = useState(false);
  const [toolbarTop, setToolbarTop] = useState<number | null>(null);
  const widget = useWidgetState();
  const isPhone = useMediaQuery("(max-width: 639px)");
  const isWide = useMediaQuery("(min-width: 1024px)", true);
  const docked = isPhone || (widget.open && !isWide);

  const verseEl = useCallback(
    (n: number) => containerRef.current?.querySelector<HTMLButtonElement>(`button[data-verse="${n}"]`) ?? null,
    [],
  );

  // Deep links: #v16 or #v16-18 select and scroll to the range.
  useEffect(() => {
    const fromHash = parseVerseHash(window.location.hash);
    if (!fromHash) return;
    setRange(fromHash);
    setAnchor(fromHash.start);
    verseEl(fromHash.start)?.scrollIntoView({ block: "center" });
  }, [verseEl]);

  // Reflect the selection on the server-rendered buttons.
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    for (const el of root.querySelectorAll<HTMLButtonElement>("button[data-verse]")) {
      const n = Number(el.dataset.verse);
      el.setAttribute("aria-pressed", range && n >= range.start && n <= range.end ? "true" : "false");
    }
  }, [range]);

  // Desktop toolbar sits just below the last selected verse.
  useLayoutEffect(() => {
    if (!range || docked) {
      setToolbarTop(null);
      return;
    }
    const measure = () => {
      const el = verseEl(range.end);
      const root = containerRef.current;
      if (!el || !root) return;
      const a = el.getBoundingClientRect();
      const b = root.getBoundingClientRect();
      setToolbarTop(a.bottom - b.top + 6);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [range, docked, verseEl, widget.open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && range) {
        setRange(null);
        setExtendMode(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [range]);

  // Keep page content clear of the mobile toolbar.
  useEffect(() => {
    document.documentElement.style.setProperty("--toolbar-height", range && docked ? "8.5rem" : "0px");
    return () => document.documentElement.style.setProperty("--toolbar-height", "0px");
  }, [range, docked]);

  function onClick(e: React.MouseEvent<HTMLDivElement>) {
    const target = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-verse]");
    if (!target || !containerRef.current?.contains(target)) return;
    const n = Number(target.dataset.verse);
    if ((e.shiftKey || extendMode) && anchor != null) {
      setRange({ start: Math.min(anchor, n), end: Math.max(anchor, n) });
      setExtendMode(false);
      return;
    }
    if (range && range.start === n && range.end === n) {
      setRange(null);
      setAnchor(null);
      return;
    }
    setAnchor(n);
    setRange({ start: n, end: n });
  }

  function selectedVerses(r: SelectionRange) {
    const out: Array<{ number: number; text: string }> = [];
    for (let n = r.start; n <= r.end; n++) {
      const text = verseEl(n)?.querySelector(".verse-text")?.textContent;
      if (text) out.push({ number: n, text });
    }
    return out;
  }

  function ask(mode: AskMode) {
    if (!range) return;
    widgetStore.ask(mode, {
      translation,
      translationName,
      osis,
      chapter,
      start: range.start,
      end: range.end,
      label: verseLabel(osis, chapter, range.start, range.end),
      verses: selectedVerses(range),
    });
    // On small screens the widget opens as a bottom sheet; keep the selection visible above it.
    if (!isWide) {
      const el = verseEl(range.start);
      if (el) window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 72, behavior: "smooth" });
    }
  }

  const first = range ? verseEl(range.start) : null;

  return (
    <div ref={containerRef} className="relative" onClick={onClick}>
      {children}
      {range ? (
        <VerseToolbar
          key={`${range.start}-${range.end}`}
          translation={translation}
          translationName={translationName}
          osis={osis}
          chapter={chapter}
          range={range}
          label={verseLabel(osis, chapter, range.start, range.end)}
          signedIn={signedIn}
          aiEnabled={aiEnabled}
          docked={docked}
          top={toolbarTop}
          currentHighlight={first?.dataset.hl ?? null}
          bookmarked={first?.dataset.bm === "1"}
          extendMode={extendMode}
          onToggleExtend={() => setExtendMode((v) => !v)}
          onAsk={ask}
          getText={() => selectedVerses(range)}
          onClose={() => {
            setRange(null);
            setExtendMode(false);
          }}
        />
      ) : null}
    </div>
  );
}
