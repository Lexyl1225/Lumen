"use client";

import {
  BookmarkIcon,
  CopyIcon,
  HighlighterIcon,
  LightbulbIcon,
  NotebookPenIcon,
  Share2Icon,
  SparklesIcon,
  UnfoldVerticalIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { readHref } from "@/lib/verse-id";
import { cn } from "@/lib/utils";
import { saveNote, setHighlight, toggleBookmark } from "@/server/progress/actions";
import type { AskMode } from "@/components/widget/widget-store";
import type { SelectionRange } from "./ChapterSelection";

const COLORS = [
  { id: "amber", name: "Amber", swatch: "var(--hl-amber)" },
  { id: "sage", name: "Sage", swatch: "var(--hl-sage)" },
  { id: "sky", name: "Sky", swatch: "var(--hl-sky)" },
  { id: "rose", name: "Rose", swatch: "var(--hl-rose)" },
] as const;

function ToolButton({
  label,
  srLabel,
  icon,
  onClick,
  disabled,
  pressed,
  describedBy,
}: {
  label: string;
  srLabel: string;
  icon: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  pressed?: boolean;
  describedBy?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={srLabel}
      aria-pressed={pressed}
      aria-describedby={describedBy}
      className={cn(
        "inline-flex min-h-11 min-w-11 flex-col items-center justify-center gap-0.5 rounded-md px-2 text-[0.7rem] font-medium text-ink-soft hover:bg-surface-2 hover:text-ink disabled:opacity-45 sm:flex-row sm:gap-1.5 sm:text-sm",
        pressed && "bg-accent-wash text-accent",
      )}
    >
      <span aria-hidden className="[&_svg]:size-[18px]">
        {icon}
      </span>
      <span aria-hidden>{label}</span>
    </button>
  );
}

export function VerseToolbar(props: {
  translation: string;
  translationName: string;
  osis: string;
  chapter: number;
  range: SelectionRange;
  label: string;
  signedIn: boolean;
  aiEnabled: boolean;
  docked: boolean;
  top: number | null;
  currentHighlight: string | null;
  bookmarked: boolean;
  extendMode: boolean;
  onToggleExtend: () => void;
  onAsk: (mode: AskMode) => void;
  getText: () => Array<{ number: number; text: string }>;
  onClose: () => void;
}) {
  const { range, label, signedIn, translation, osis, chapter } = props;
  const pathname = usePathname();
  const [status, setStatus] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteBody, setNoteBody] = useState("");
  const [pending, startTransition] = useTransition();
  const aiNoteId = useId();
  const loginHref = `/login?next=${encodeURIComponent(pathname)}`;
  const rangeInput = { translation, osis, chapter, start: range.start, end: range.end };

  function needAccount(what: string) {
    setStatus(`Sign in to save ${what}.`);
  }

  function highlight(color: (typeof COLORS)[number]["id"] | null) {
    if (!signedIn) return needAccount("highlights");
    startTransition(async () => {
      const r = await setHighlight({ range: rangeInput, color });
      setStatus(r.ok ? (color ? "Highlighted." : "Highlight removed.") : r.error);
    });
  }

  function bookmark() {
    if (!signedIn) return needAccount("bookmarks");
    startTransition(async () => {
      const r = await toggleBookmark({ translation, osis, chapter, verse: range.start });
      setStatus(r.ok ? (r.data.bookmarked ? "Bookmarked." : "Bookmark removed.") : r.error);
    });
  }

  function submitNote(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const r = await saveNote({ range: rangeInput, body: noteBody });
      if (r.ok) {
        setNoteOpen(false);
        setNoteBody("");
        setStatus("Note saved.");
      } else setStatus(r.error);
    });
  }

  function plainText() {
    const verses = props.getText();
    const body = verses.length === 1 ? verses[0].text : verses.map((v) => `${v.number} ${v.text}`).join(" ");
    return `${body}\n— ${label} (${props.translationName})`;
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(plainText());
      setStatus("Copied.");
    } catch {
      setStatus("Copy is not available in this browser.");
    }
  }

  async function share() {
    const url = new URL(readHref(translation, osis, chapter, range.start, range.end), window.location.origin).toString();
    try {
      if (navigator.share) {
        await navigator.share({ title: `${label} (${props.translationName})`, text: plainText(), url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setStatus("Link copied.");
    } catch (err) {
      if ((err as Error).name !== "AbortError") setStatus("Sharing is not available here.");
    }
  }

  const aiDisabled = !props.aiEnabled;

  return (
    <div
      role="toolbar"
      aria-label={`Actions for ${label}`}
      className={cn(
        "z-30 border border-rule bg-surface text-ink shadow-soft",
        props.docked
          ? "fixed inset-x-0 rounded-t-xl border-x-0 border-b-0 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2"
          : "absolute right-0 left-0 rounded-lg p-1.5 sm:left-auto",
      )}
      style={props.docked ? { bottom: "var(--widget-offset)" } : { top: props.top ?? 0 }}
    >
      <div className="flex items-center justify-between gap-2 px-1">
        <p className="text-sm font-semibold">
          {label} <span className="font-normal text-muted">· {props.translationName}</span>
        </p>
        <button
          type="button"
          onClick={props.onClose}
          className="inline-flex size-11 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-ink sm:size-9"
        >
          <XIcon className="size-4" aria-hidden />
          <span className="sr-only">Clear selection</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 px-1 pb-1">
        <Button
          variant="primary"
          size="sm"
          className="min-h-11 flex-1 sm:flex-none"
          onClick={() => props.onAsk("explain")}
          disabled={aiDisabled}
          aria-label={`Explain ${label}`}
          aria-describedby={aiDisabled ? aiNoteId : undefined}
        >
          <LightbulbIcon aria-hidden /> Explain
        </Button>
        <Button
          variant="secondary"
          size="sm"
          className="min-h-11 flex-1 sm:flex-none"
          onClick={() => props.onAsk("understand")}
          disabled={aiDisabled}
          aria-label={`Help me understand ${label}`}
          aria-describedby={aiDisabled ? aiNoteId : undefined}
        >
          <SparklesIcon aria-hidden /> Help me understand
        </Button>
      </div>

      <div className="flex items-center justify-between gap-0.5 sm:justify-start">
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label={`Highlight ${label}`}
              className={cn(
                "inline-flex min-h-11 min-w-11 flex-col items-center justify-center gap-0.5 rounded-md px-2 text-[0.7rem] font-medium text-ink-soft hover:bg-surface-2 hover:text-ink sm:flex-row sm:gap-1.5 sm:text-sm",
                props.currentHighlight && "text-accent",
              )}
            >
              <HighlighterIcon className="size-[18px]" aria-hidden />
              <span aria-hidden>Highlight</span>
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-auto p-2">
            {signedIn ? (
              <div className="flex items-center gap-1" role="group" aria-label="Highlight color">
                {COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => highlight(c.id)}
                    aria-label={`${c.name} highlight`}
                    aria-pressed={props.currentHighlight === c.id}
                    className="inline-flex size-11 items-center justify-center rounded-md hover:bg-surface-2 aria-pressed:ring-2 aria-pressed:ring-accent"
                  >
                    <span className="size-6 rounded-full border border-rule" style={{ background: c.swatch }} />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => highlight(null)}
                  className="min-h-11 rounded-md px-3 text-sm text-muted hover:bg-surface-2 hover:text-ink"
                >
                  Remove
                </button>
              </div>
            ) : (
              <p className="max-w-56 p-2 text-sm">
                <Link href={loginHref} className="font-semibold text-accent underline underline-offset-2">
                  Sign in
                </Link>{" "}
                to keep private highlights.
              </p>
            )}
          </PopoverContent>
        </Popover>
        <ToolButton
          label="Note"
          srLabel={`Add a note to ${label}`}
          icon={<NotebookPenIcon />}
          onClick={() => (signedIn ? setNoteOpen(true) : needAccount("notes"))}
        />
        <ToolButton
          label="Bookmark"
          srLabel={`${props.bookmarked ? "Remove bookmark from" : "Bookmark"} ${verseLabelStart(label)}`}
          icon={<BookmarkIcon />}
          pressed={props.bookmarked}
          onClick={bookmark}
          disabled={pending}
        />
        <ToolButton label="Copy" srLabel={`Copy ${label}`} icon={<CopyIcon />} onClick={copy} />
        <ToolButton label="Share" srLabel={`Share ${label}`} icon={<Share2Icon />} onClick={share} />
        <ToolButton
          label="Extend"
          srLabel={props.extendMode ? "Cancel extending the selection" : "Extend selection: tap another verse"}
          icon={<UnfoldVerticalIcon />}
          pressed={props.extendMode}
          onClick={props.onToggleExtend}
        />
      </div>

      <div aria-live="polite" className="px-1 text-sm text-muted empty:hidden">
        {props.extendMode ? <p className="pb-1">Tap another verse in this chapter to select the range.</p> : null}
        {aiDisabled ? (
          <p id={aiNoteId} className="pb-1">
            Explain is next: this server has no AI key configured yet.
          </p>
        ) : null}
        {status ? (
          <p className="pb-1">
            {status}{" "}
            {status.startsWith("Sign in") ? (
              <Link href={loginHref} className="font-semibold text-accent underline underline-offset-2">
                Sign in
              </Link>
            ) : null}
          </p>
        ) : null}
      </div>

      <Dialog open={noteOpen} onOpenChange={setNoteOpen}>
        <DialogContent title={`Note on ${label}`} description="Private to you. Markdown is supported.">
          <form onSubmit={submitNote} className="flex flex-col gap-3">
            <Textarea
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              rows={6}
              maxLength={10000}
              required
              aria-label={`Note on ${label}`}
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <Button variant="quiet" onClick={() => setNoteOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" disabled={pending || !noteBody.trim()}>
                {pending ? "Saving…" : "Save note"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Bookmarks are per verse; a range bookmarks its first verse. */
function verseLabelStart(label: string): string {
  return label.replace(/–\d+$/, "");
}
