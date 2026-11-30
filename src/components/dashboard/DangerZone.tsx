"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { deleteAccount } from "@/server/account/actions";

export function DangerZone() {
  const router = useRouter();
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button asChild variant="secondary">
        <a href="/api/export" download>
          Export my data (JSON)
        </a>
      </Button>
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="quiet" className="text-danger">
            Delete account…
          </Button>
        </DialogTrigger>
        <DialogContent
          title="Delete your account?"
          description="This permanently removes your profile, progress, notes, highlights, bookmarks, plan enrollments, and conversations. It cannot be undone."
        >
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                const r = await deleteAccount({ confirm });
                if (!r.ok) {
                  setError(r.error);
                  return;
                }
                try {
                  localStorage.clear();
                  sessionStorage.clear();
                } catch {}
                navigator.serviceWorker?.controller?.postMessage({ type: "clear" });
                router.replace("/");
                router.refresh();
              });
            }}
          >
            <Label htmlFor="confirm-delete">Type DELETE to confirm</Label>
            <Input id="confirm-delete" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
            {error ? (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            ) : null}
            <Button type="submit" variant="danger" disabled={pending || confirm !== "DELETE"}>
              {pending ? "Deleting…" : "Delete everything"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
