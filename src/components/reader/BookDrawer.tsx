"use client";

import { ChevronDownIcon, LibraryIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Dialog, DialogTrigger, SheetContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { DrawerGroup } from "@/server/bible/canon";

/** Books grouped by testament. The deuterocanon group appears only when the translation has it. */
export function BookDrawer({
  groups,
  translation,
  translationName,
  currentOsis,
  currentChapter,
}: {
  groups: DrawerGroup[];
  translation: string;
  translationName: string;
  currentOsis: string;
  currentChapter: number;
}) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(currentOsis);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="inline-flex min-h-11 items-center gap-2 rounded-md border border-rule bg-surface px-3 text-sm font-medium hover:bg-surface-2">
        <LibraryIcon className="size-4" aria-hidden />
        Books
      </DialogTrigger>
      <SheetContent title={`Books · ${translationName}`}>
        <nav aria-label="Books of the Bible" className="px-2 py-3">
          {groups.map((g) => (
            <section key={g.testament} className="mb-4">
              <h3 className="px-2 pb-1 text-xs font-semibold uppercase tracking-[0.12em] text-muted">{g.label}</h3>
              <ul>
                {g.books.map((b) => {
                  const isOpen = expanded === b.osis;
                  return (
                    <li key={b.osis}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setExpanded(isOpen ? null : b.osis)}
                        className={cn(
                          "flex min-h-11 w-full items-center justify-between rounded-md px-2 text-left hover:bg-surface-2",
                          b.osis === currentOsis && "font-semibold text-accent",
                        )}
                      >
                        <span>{b.name}</span>
                        <ChevronDownIcon className={cn("size-4 text-muted transition-transform", isOpen && "rotate-180")} aria-hidden />
                      </button>
                      {isOpen ? (
                        <div className="grid grid-cols-6 gap-1 px-1 pb-3 pt-1">
                          {Array.from({ length: b.chapterCount }, (_, i) => i + 1).map((ch) => {
                            const current = b.osis === currentOsis && ch === currentChapter;
                            const deutero = b.deuteroChapters.includes(ch);
                            return (
                              <Link
                                key={ch}
                                href={`/read/${translation}/${b.osis}/${ch}`}
                                onClick={() => setOpen(false)}
                                aria-current={current ? "page" : undefined}
                                aria-label={`${b.name} ${ch}${deutero ? " (deuterocanonical portion)" : ""}`}
                                title={deutero ? "Deuterocanonical portion" : undefined}
                                className={cn(
                                  "flex min-h-11 items-center justify-center rounded-md border border-transparent text-sm tabular-nums hover:border-rule hover:bg-surface-2",
                                  current && "bg-accent text-accent-ink hover:bg-accent",
                                  deutero && !current && "border-dashed border-rule italic",
                                )}
                              >
                                {ch}
                              </Link>
                            );
                          })}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>
      </SheetContent>
    </Dialog>
  );
}
