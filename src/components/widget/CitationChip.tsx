import Link from "next/link";
import { widgetStore } from "./widget-store";

/** A citation that routes to the reader at that verse. */
export function CitationChip({ label, href }: { label: string; href: string }) {
  return (
    <Link
      href={href}
      onClick={() => {
        // Keep the panel open on wide screens; on phones, get out of the way of the text.
        if (window.matchMedia("(max-width: 1023px)").matches) widgetStore.close();
      }}
      className="mx-0.5 inline-flex min-h-7 items-center rounded-full border border-rule bg-surface-2 px-2 align-baseline font-sans text-[0.8em] font-semibold text-accent no-underline hover:border-accent"
      aria-label={`Open ${label} in the reader`}
    >
      {label}
    </Link>
  );
}
