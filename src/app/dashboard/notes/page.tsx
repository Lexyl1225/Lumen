import type { Metadata } from "next";
import Link from "next/link";
import { NoteEditor } from "@/components/dashboard/NoteEditor";
import { readHref, verseLabel } from "@/lib/verse-id";
import { requirePageUser } from "@/server/auth";
import { renderNoteMarkdown } from "@/server/markdown";
import { getUserNotes } from "@/server/progress/queries";

export const runtime = "nodejs";
export const metadata: Metadata = { title: "Notes · Lumen", robots: { index: false } };

export default async function NotesPage() {
  const user = await requirePageUser("/dashboard/notes");
  const notes = await getUserNotes(user.id);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 bottom-safe">
      <h1 className="font-serif text-3xl font-semibold">Notes</h1>
      <p className="mt-2 text-muted">Private to you. Markdown is supported; HTML is never rendered as-is.</p>
      {notes.length === 0 ? (
        <p className="mt-8 text-muted">
          No notes yet. In the reader, select a verse and choose <strong>Note</strong>.
        </p>
      ) : (
        <ul className="mt-6 flex flex-col divide-y divide-rule">
          {notes.map((n) => {
            const label = verseLabel(n.osis, n.chapter, n.verseStart, n.verseEnd);
            return (
              <li key={n.id} className="py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <Link href={readHref(n.translationId, n.osis, n.chapter, n.verseStart, n.verseEnd)} className="font-semibold text-accent">
                    {label} <span className="text-xs font-normal uppercase text-muted">{n.translationId}</span>
                  </Link>
                  <span className="text-xs text-muted">{n.updatedAt.toLocaleDateString("en", { timeZone: user.timezone })}</span>
                </div>
                <NoteEditor id={n.id} body={n.body} label={label}>
                  <div className="prose-lumen mt-2" dangerouslySetInnerHTML={{ __html: renderNoteMarkdown(n.body) }} />
                </NoteEditor>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
