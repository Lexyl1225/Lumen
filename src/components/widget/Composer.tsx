"use client";

import { SendHorizontalIcon, SquareIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

export function Composer({
  onSend,
  onStop,
  busy,
  disabled,
  placeholder,
}: {
  onSend: (text: string) => void;
  onStop: () => void;
  busy: boolean;
  disabled: boolean;
  placeholder: string;
}) {
  const [text, setText] = useState("");

  function submit() {
    const t = text.trim();
    if (!t || busy || disabled) return;
    onSend(t);
    setText("");
  }

  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label htmlFor="lumen-composer" className="sr-only">
        Ask a question about the Bible
      </label>
      <textarea
        id="lumen-composer"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
        rows={1}
        maxLength={2000}
        disabled={disabled}
        placeholder={placeholder}
        className="max-h-32 min-h-11 flex-1 resize-none rounded-md border border-rule bg-bg px-3 py-2.5 text-base leading-snug text-ink placeholder:text-faint disabled:opacity-60"
      />
      {busy ? (
        <button
          type="button"
          onClick={onStop}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-rule bg-surface hover:bg-surface-2"
        >
          <SquareIcon className="size-4" aria-hidden />
          <span className="sr-only">Stop answering</span>
        </button>
      ) : (
        <button
          type="submit"
          disabled={disabled || !text.trim()}
          className={cn(
            "inline-flex size-11 shrink-0 items-center justify-center rounded-md bg-accent text-accent-ink hover:bg-accent-hover disabled:opacity-40",
          )}
        >
          <SendHorizontalIcon className="size-4" aria-hidden />
          <span className="sr-only">Send question</span>
        </button>
      )}
    </form>
  );
}
