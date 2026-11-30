"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { deleteNote, updateNote } from "@/server/progress/actions";

export function NoteEditor({ id, body, label, children }: { id: number; body: string; label: string; children: React.ReactNode }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(body);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!editing) {
    return (
      <div>
        {children}
        <div className="mt-2 flex gap-2">
          <Button size="sm" variant="quiet" className="min-h-11" onClick={() => setEditing(true)} aria-label={`Edit note on ${label}`}>
            Edit
          </Button>
          <Button
            size="sm"
            variant="quiet"
            className="min-h-11 text-danger"
            aria-label={`Delete note on ${label}`}
            disabled={pending}
            onClick={() => {
              if (!window.confirm("Delete this note?")) return;
              start(async () => {
                const r = await deleteNote({ id });
                if (!r.ok) setError(r.error);
              });
            }}
          >
            Delete
          </Button>
        </div>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await updateNote({ id, body: value });
          if (r.ok) setEditing(false);
          else setError(r.error);
        });
      }}
    >
      <Textarea value={value} onChange={(e) => setValue(e.target.value)} rows={5} maxLength={10000} aria-label={`Note on ${label}`} />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="sm" className="min-h-11" disabled={pending || !value.trim()}>
          Save
        </Button>
        <Button size="sm" variant="quiet" className="min-h-11" onClick={() => setEditing(false)}>
          Cancel
        </Button>
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
    </form>
  );
}
