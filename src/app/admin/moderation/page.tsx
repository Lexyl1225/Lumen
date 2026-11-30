import Link from "next/link";
import { ActionButton } from "@/components/ui/action-button";
import { Badge } from "@/components/ui/card";
import { clearThreadFlag, setThreadHidden } from "@/server/admin/actions";
import { getFlaggedThreads, getThreadMessagesAdmin } from "@/server/admin/queries";
import { requirePagePermission } from "@/server/auth";

export const runtime = "nodejs";

export default async function AdminModeration({ searchParams }: { searchParams: Promise<{ thread?: string }> }) {
  await requirePagePermission("moderation.manage", "/admin/moderation");
  const sp = await searchParams;
  const threads = await getFlaggedThreads();
  const selected = sp.thread && threads.some((t) => t.id === sp.thread) ? sp.thread : null;
  const messages = selected ? await getThreadMessagesAdmin(selected) : [];

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section>
        <h2 className="text-lg font-semibold">Flagged and reported threads</h2>
        <p className="mt-1 text-sm text-muted">Flagged by the safety check (e.g. crisis language) or reported by the reader.</p>
        {threads.length === 0 ? <p className="mt-4 text-muted">Nothing to review.</p> : null}
        <ul className="mt-3 flex flex-col divide-y divide-rule">
          {threads.map((t) => (
            <li key={t.id} className="flex flex-col gap-2 py-3">
              <Link href={`/admin/moderation?thread=${t.id}`} className="font-medium hover:text-accent">
                {t.title}
              </Link>
              <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
                {t.email} · {t.messages} messages
                {t.flagReason ? <Badge>{t.flagReason}</Badge> : null}
                {t.reportedAt ? <Badge>reported</Badge> : null}
                {t.hiddenAt ? <Badge>hidden from user</Badge> : null}
              </p>
              <div className="flex flex-wrap gap-2">
                <ActionButton action={setThreadHidden} input={{ threadId: t.id, hidden: !t.hiddenAt }} size="sm" className="min-h-11">
                  {t.hiddenAt ? "Unhide" : "Hide from user’s history"}
                </ActionButton>
                {t.flagged || t.reportedAt ? (
                  <ActionButton action={clearThreadFlag} input={{ threadId: t.id }} size="sm" variant="quiet" className="min-h-11">
                    Clear flag
                  </ActionButton>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section aria-label="Thread transcript" className="rounded-lg border border-rule bg-surface p-4">
        {selected ? (
          <ol className="flex flex-col gap-3">
            {messages.map((m) => (
              <li key={m.id}>
                <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                  {m.role}
                  {m.flagged ? " · flagged" : ""}
                </p>
                <p className="whitespace-pre-wrap text-sm">{m.content}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-sm text-muted">Select a thread to read it.</p>
        )}
      </section>
    </div>
  );
}
