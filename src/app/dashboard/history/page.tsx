import type { Metadata } from "next";
import { OpenThreadButton } from "@/components/dashboard/OpenThreadButton";
import { ActionButton } from "@/components/ui/action-button";
import { deleteThread, reportThread } from "@/server/account/actions";
import { requirePageUser } from "@/server/auth";
import { getUserThreads } from "@/server/progress/queries";

export const runtime = "nodejs";
export const metadata: Metadata = { title: "Study history · Lumen", robots: { index: false } };

export default async function HistoryPage() {
  const user = await requirePageUser("/dashboard/history");
  const threads = await getUserThreads(user.id);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 bottom-safe">
      <h1 className="font-serif text-3xl font-semibold">Study history</h1>
      <p className="mt-2 text-muted">Your conversations with Ask Lumen. Open one to continue it in the widget.</p>
      {threads.length === 0 ? (
        <p className="mt-8 text-muted">No conversations yet.</p>
      ) : (
        <ul className="mt-6 flex flex-col divide-y divide-rule">
          {threads.map((t) => (
            <li key={t.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <OpenThreadButton id={t.id} title={t.title} />
                <p className="text-xs text-muted">
                  {t.updatedAt.toLocaleString("en", { timeZone: user.timezone, dateStyle: "medium", timeStyle: "short" })} · {t.messages}{" "}
                  messages{t.reportedAt ? " · reported" : ""}
                </p>
              </div>
              <div className="flex gap-2">
                {t.reportedAt ? null : (
                  <ActionButton
                    action={reportThread}
                    input={{ threadId: t.id }}
                    size="sm"
                    variant="quiet"
                    className="min-h-11"
                    confirm="Report this conversation to the moderators? They will be able to read it."
                    done="Reported."
                  >
                    Report
                  </ActionButton>
                )}
                <ActionButton
                  action={deleteThread}
                  input={{ threadId: t.id }}
                  size="sm"
                  variant="quiet"
                  className="min-h-11 text-danger"
                  confirm="Delete this conversation permanently?"
                >
                  Delete
                </ActionButton>
              </div>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
