"use client";

import { MinusIcon, PlusIcon, TypeIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DEFAULT_PREFS, PREFS_STORAGE_KEY, applyPrefs } from "@/components/site/theme";
import { cn } from "@/lib/utils";
import type { ReaderPrefs } from "@/db/schema";
import { saveReaderPrefs } from "@/server/progress/actions";

const THEMES: Array<{ id: ReaderPrefs["theme"]; name: string; bg: string; ink: string }> = [
  { id: "paper", name: "Paper", bg: "#f6f1e7", ink: "#1f1c18" },
  { id: "sepia", name: "Sepia", bg: "#efe2c6", ink: "#2e2416" },
  { id: "night", name: "Night", bg: "#13120f", ink: "#ebe5d8" },
];

function readLocal(): ReaderPrefs | null {
  try {
    return JSON.parse(localStorage.getItem(PREFS_STORAGE_KEY) ?? "null");
  } catch {
    return null;
  }
}

/** Theme, font size, line height, measure. Saved per user when signed in, else in localStorage. */
export function ReaderChrome({ signedIn, serverPrefs }: { signedIn: boolean; serverPrefs: ReaderPrefs | null }) {
  const [prefs, setPrefs] = useState<ReaderPrefs>(serverPrefs ?? DEFAULT_PREFS);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const first = useRef(true);

  useEffect(() => {
    if (!serverPrefs) {
      const local = readLocal();
      if (local) setPrefs({ ...DEFAULT_PREFS, ...local });
    }
  }, [serverPrefs]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    applyPrefs(prefs);
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {}
    if (signedIn) {
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => void saveReaderPrefs(prefs), 600);
    }
  }, [prefs, signedIn]);

  const update = (patch: Partial<ReaderPrefs>) => setPrefs((p) => ({ ...p, ...patch }));

  return (
    <Popover>
      <PopoverTrigger className="inline-flex size-11 items-center justify-center rounded-md border border-rule bg-surface hover:bg-surface-2">
        <TypeIcon className="size-4" aria-hidden />
        <span className="sr-only">Reading settings</span>
      </PopoverTrigger>
      <PopoverContent>
        <fieldset>
          <legend className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted">Theme</legend>
          <div className="grid grid-cols-3 gap-2">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={prefs.theme === t.id}
                onClick={() => update({ theme: t.id })}
                className={cn(
                  "flex min-h-11 items-center justify-center rounded-md border text-sm font-medium",
                  prefs.theme === t.id ? "border-accent ring-2 ring-accent" : "border-rule",
                )}
                style={{ background: t.bg, color: t.ink }}
              >
                {t.name}
              </button>
            ))}
          </div>
        </fieldset>

        <Stepper
          label="Text size"
          value={`${prefs.fontSize}px`}
          onDec={() => update({ fontSize: Math.max(15, prefs.fontSize - 1) })}
          onInc={() => update({ fontSize: Math.min(30, prefs.fontSize + 1) })}
        />
        <Stepper
          label="Line height"
          value={prefs.lineHeight.toFixed(1)}
          onDec={() => update({ lineHeight: Math.max(1.3, Math.round((prefs.lineHeight - 0.1) * 10) / 10) })}
          onInc={() => update({ lineHeight: Math.min(2.2, Math.round((prefs.lineHeight + 0.1) * 10) / 10) })}
        />
        <Stepper
          label="Column width"
          value={prefs.measure <= 30 ? "Narrow" : prefs.measure >= 42 ? "Wide" : "Medium"}
          onDec={() => update({ measure: Math.max(24, prefs.measure - 3) })}
          onInc={() => update({ measure: Math.min(48, prefs.measure + 3) })}
        />
        <p className="mt-3 text-xs text-muted">{signedIn ? "Saved to your account." : "Saved in this browser."}</p>
      </PopoverContent>
    </Popover>
  );
}

function Stepper({ label, value, onDec, onInc }: { label: string; value: string; onDec: () => void; onInc: () => void }) {
  return (
    <div className="mt-3 flex items-center justify-between gap-2">
      <span className="text-sm font-medium">{label}</span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onDec}
          className="inline-flex size-11 items-center justify-center rounded-md border border-rule hover:bg-surface-2"
        >
          <MinusIcon className="size-4" aria-hidden />
          <span className="sr-only">Decrease {label.toLowerCase()}</span>
        </button>
        <span className="w-16 text-center text-sm tabular-nums" aria-live="polite">
          {value}
        </span>
        <button
          type="button"
          onClick={onInc}
          className="inline-flex size-11 items-center justify-center rounded-md border border-rule hover:bg-surface-2"
        >
          <PlusIcon className="size-4" aria-hidden />
          <span className="sr-only">Increase {label.toLowerCase()}</span>
        </button>
      </div>
    </div>
  );
}
