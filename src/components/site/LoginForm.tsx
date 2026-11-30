"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

export function LoginForm({ next, google, initialMode }: { next: string; google: boolean; initialMode: "signin" | "signup" }) {
  const router = useRouter();
  const [mode, setMode] = useState(initialMode);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const result =
      mode === "signin"
        ? await authClient.signIn.email({ email, password })
        : await authClient.signUp.email({ email, password, name: String(form.get("name") ?? "").trim() || email.split("@")[0] });
    setBusy(false);
    if (result.error) {
      setError(
        result.error.status === 429
          ? "Too many attempts. Please wait a minute and try again."
          : (result.error.message ?? "That didn’t work. Please check your details."),
      );
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <div className="mt-8">
      <div role="tablist" aria-label="Account" className="grid grid-cols-2 rounded-md border border-rule p-1">
        {(["signin", "signup"] as const).map((m) => (
          <button
            key={m}
            role="tab"
            type="button"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className={cn("min-h-11 rounded text-sm font-semibold", mode === m ? "bg-accent text-accent-ink" : "text-muted hover:text-ink")}
          >
            {m === "signin" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate={false}>
        {mode === "signup" ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="name">Name</Label>
            <Input id="name" name="name" autoComplete="name" maxLength={80} />
          </div>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            minLength={10}
            maxLength={128}
            required
            aria-describedby={mode === "signup" ? "password-hint" : undefined}
          />
          {mode === "signup" ? (
            <p id="password-hint" className="text-xs text-muted">
              At least 10 characters.
            </p>
          ) : null}
        </div>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        <Button type="submit" variant="primary" size="lg" disabled={busy}>
          {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
        </Button>
      </form>

      {google ? (
        <>
          <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-[0.12em] text-faint">
            <span className="h-px flex-1 bg-rule" /> or <span className="h-px flex-1 bg-rule" />
          </div>
          <Button
            variant="secondary"
            size="lg"
            className="w-full"
            onClick={() => authClient.signIn.social({ provider: "google", callbackURL: next })}
          >
            Continue with Google
          </Button>
        </>
      ) : null}
    </div>
  );
}
