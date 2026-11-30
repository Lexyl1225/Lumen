import { LimitsForm, PromptForm } from "@/components/admin/BotForms";
import { ActionButton } from "@/components/ui/action-button";
import { Card, CardTitle } from "@/components/ui/card";
import { purgeCache } from "@/server/admin/actions";
import { getBotSettings } from "@/server/admin/queries";
import { requirePagePermission } from "@/server/auth";
import { can } from "@/server/policy";

export const runtime = "nodejs";

export default async function AdminBot() {
  // Editors reach this page only to purge the cache; prompts and limits are admin-only.
  const user = await requirePagePermission("cache.purge", "/admin/bot");
  const s = await getBotSettings();
  const canEditPrompt = can(user.role, "prompts.edit");
  const canEditLimits = can(user.role, "limits.change");

  return (
    <div className="grid gap-4">
      <Card>
        <CardTitle>Status</CardTitle>
        <dl className="mt-3 grid grid-cols-[10rem_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted">Study aid</dt>
          <dd>{s.env.enabled ? "Enabled" : "Disabled — AI_API_KEY is not set"}</dd>
          <dt className="text-muted">Prompt version</dt>
          <dd>{s.active.version === 0 ? "0 (built-in fallback; no saved version yet)" : s.active.version}</dd>
          <dt className="text-muted">Chat model</dt>
          <dd>{s.active.model}</dd>
          <dt className="text-muted">Temperature</dt>
          <dd>{s.active.temperature}</dd>
          <dt className="text-muted">Embedding model</dt>
          <dd>{s.env.embedModel}</dd>
          <dt className="text-muted">Endpoint</dt>
          <dd className="break-all">{s.env.baseURL}</dd>
          <dt className="text-muted">Explanation cache</dt>
          <dd>
            {s.cacheEntries} entries · {s.cacheHits} hits
          </dd>
        </dl>
        <div className="mt-4">
          <ActionButton
            action={purgeCache}
            input={{}}
            variant="secondary"
            confirm="Purge every cached explanation? They will be regenerated on demand."
            done="Cache purged."
          >
            Purge explanation cache
          </ActionButton>
        </div>
      </Card>

      {canEditPrompt ? (
        <Card>
          <CardTitle>System prompt</CardTitle>
          <div className="mt-4">
            <PromptForm systemPrompt={s.active.systemPrompt} model={s.active.model} temperature={s.active.temperature} />
          </div>
          {s.versions.length ? (
            <details className="mt-6">
              <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">Version history</summary>
              <ol className="mt-2 flex flex-col divide-y divide-rule text-sm">
                {s.versions.map((v) => (
                  <li key={v.version} className="py-2">
                    <span className="font-semibold">v{v.version}</span> · {v.model} · t={v.temperature} · {v.createdBy ?? "unknown"} ·{" "}
                    {v.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                    {v.note ? <span className="text-muted"> — {v.note}</span> : null}
                  </li>
                ))}
              </ol>
            </details>
          ) : null}
        </Card>
      ) : null}

      {canEditLimits ? (
        <Card>
          <CardTitle>Daily limits</CardTitle>
          <div className="mt-4">
            <LimitsForm limits={s.limits} />
          </div>
        </Card>
      ) : null}
    </div>
  );
}
