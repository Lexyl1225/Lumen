"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { savePlan } from "@/server/admin/actions";

export interface PlanDraft {
  id?: number;
  slug: string;
  name: string;
  description: string;
  published: boolean;
  daysText: string;
}

export function PlanEditor({ draft }: { draft: PlanDraft }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        start(async () => {
          const r = await savePlan({
            id: draft.id,
            slug: String(f.get("slug") ?? ""),
            name: String(f.get("name") ?? ""),
            description: String(f.get("description") ?? ""),
            published: f.get("published") === "on",
            daysText: String(f.get("daysText") ?? ""),
          });
          if (r.ok) {
            setMessage({ ok: true, text: "Saved." });
            router.push(`/admin/plans?edit=${r.data.id}`);
            router.refresh();
          } else setMessage({ ok: false, text: r.error });
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="plan-name">Name</Label>
          <Input id="plan-name" name="name" defaultValue={draft.name} required minLength={3} maxLength={80} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="plan-slug">Slug</Label>
          <Input id="plan-slug" name="slug" defaultValue={draft.slug} required pattern="[a-z0-9-]{3,48}" />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="plan-description">Description</Label>
        <Textarea id="plan-description" name="description" defaultValue={draft.description} rows={2} maxLength={500} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="plan-days">Days — one line per day, references separated by “;”</Label>
        <Textarea
          id="plan-days"
          name="daysText"
          defaultValue={draft.daysText}
          rows={14}
          className="font-mono text-sm"
          placeholder={"Gen 1-3; Matt 1\nGen 4-6; Matt 2\nGen 7-9; Ps 1"}
          aria-describedby="plan-days-help"
        />
        <p id="plan-days-help" className="text-xs text-muted">
          Whole chapters only. Each reference is checked with the reference parser; out-of-range chapters are rejected.
        </p>
      </div>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" name="published" defaultChecked={draft.published} className="size-5 accent-[var(--accent)]" />
        Published (readers can enroll)
      </label>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : draft.id ? "Save plan" : "Create plan"}
        </Button>
        {message ? (
          <span role="status" className={message.ok ? "text-sm text-success" : "text-sm text-danger"}>
            {message.text}
          </span>
        ) : null}
      </div>
    </form>
  );
}
