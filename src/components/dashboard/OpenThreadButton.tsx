"use client";

import { widgetStore } from "@/components/widget/widget-store";

/** Reopens a saved conversation in the floating widget. */
export function OpenThreadButton({ id, title }: { id: string; title: string }) {
  return (
    <button
      type="button"
      onClick={() => widgetStore.openThread(id)}
      className="min-h-11 text-left font-medium hover:text-accent"
      aria-label={`Open conversation: ${title}`}
    >
      <span className="line-clamp-2">{title}</span>
    </button>
  );
}
