"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { saveLimits, savePromptVersion } from "@/server/admin/actions";

function Status({ message }: { message: { ok: boolean; text: string } | null }) {
  if (!message) return null;
  return (
    <span role="status" className={message.ok ? "text-sm text-success" : "text-sm text-danger"}>
      {message.text}
    </span>
  );
}

export function PromptForm({ systemPrompt, model, temperature }: { systemPrompt: string; model: string; temperature: number }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        start(async () => {
          const r = await savePromptVersion({
            systemPrompt: String(f.get("systemPrompt") ?? ""),
            model: String(f.get("model") ?? ""),
            temperature: Number(f.get("temperature")),
            note: String(f.get("note") ?? ""),
          });
          setMessage(r.ok ? { ok: true, text: `Saved as version ${r.data.version}.` } : { ok: false, text: r.error });
        });
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="systemPrompt">System prompt</Label>
        <Textarea id="systemPrompt" name="systemPrompt" defaultValue={systemPrompt} rows={16} className="font-mono text-sm" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="model">Model</Label>
          <Input id="model" name="model" defaultValue={model} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="temperature">Temperature (0–0.7)</Label>
          <Input id="temperature" name="temperature" type="number" min={0} max={0.7} step={0.05} defaultValue={temperature} required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="note">Change note</Label>
          <Input id="note" name="note" maxLength={200} placeholder="What changed?" />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : "Save as new version"}
        </Button>
        <Status message={message} />
      </div>
      <p className="text-xs text-muted">
        Saving never overwrites history. Cached explanations are keyed by prompt version, so a new version starts a fresh cache.
      </p>
    </form>
  );
}

const LIMIT_FIELDS = [
  ["anonDaily", "Signed-out questions per day (per IP)"],
  ["userDaily", "Questions per reader per day"],
  ["perMinute", "Burst limit per minute"],
  ["ipDaily", "Ceiling per IP per day"],
  ["semanticDaily", "Semantic searches per IP per day"],
] as const;

export function LimitsForm({ limits }: { limits: Record<(typeof LIMIT_FIELDS)[number][0], number> }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const values = Object.fromEntries(LIMIT_FIELDS.map(([k]) => [k, Number(f.get(k))]));
        start(async () => {
          const r = await saveLimits(values);
          setMessage(r.ok ? { ok: true, text: "Limits saved." } : { ok: false, text: r.error });
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {LIMIT_FIELDS.map(([key, label]) => (
          <div key={key} className="flex flex-col gap-1.5">
            <Label htmlFor={`limit-${key}`}>{label}</Label>
            <Input id={`limit-${key}`} name={key} type="number" min={0} step={1} defaultValue={limits[key]} required />
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : "Save limits"}
        </Button>
        <Status message={message} />
      </div>
    </form>
  );
}
