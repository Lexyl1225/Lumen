"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { saveSettings } from "@/server/account/actions";

export function SettingsForm({ tradition, timezone }: { tradition: string; timezone: string }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const values = { tradition: String(f.get("tradition")), timezone: String(f.get("timezone")).trim(), uiLanguage: "en" };
        start(async () => {
          const r = await saveSettings(values);
          if (r.ok) {
            try {
              localStorage.setItem("lumen:tradition", values.tradition);
            } catch {}
          }
          setMessage(r.ok ? { ok: true, text: "Saved." } : { ok: false, text: r.error });
        });
      }}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="tradition">Explanation tradition</Label>
        <Select id="tradition" name="tradition" defaultValue={tradition} aria-describedby="tradition-help">
          <option value="textual">Textual (no denominational system)</option>
          <option value="protestant">Protestant vocabulary</option>
          <option value="catholic">Catholic vocabulary</option>
        </Select>
        <p id="tradition-help" className="text-xs text-muted">
          Shapes the study aid’s vocabulary. It never attacks another tradition.
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="timezone">Timezone</Label>
        <Input id="timezone" name="timezone" defaultValue={timezone} list="tz-list" aria-describedby="tz-help" />
        <datalist id="tz-list">
          {["Asia/Manila", "Asia/Singapore", "Asia/Tokyo", "Europe/London", "America/New_York", "America/Los_Angeles", "Australia/Sydney", "UTC"].map(
            (tz) => (
              <option key={tz} value={tz} />
            ),
          )}
        </datalist>
        <p id="tz-help" className="text-xs text-muted">
          Streaks and plan days follow your local date.
        </p>
      </div>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : "Save settings"}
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
