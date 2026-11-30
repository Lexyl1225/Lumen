import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/site/LoginForm";
import { authProviders, getSessionUser } from "@/server/auth";

export const runtime = "nodejs";
export const metadata: Metadata = { title: "Sign in · Lumen", robots: { index: false } };

function safeNext(next: string | undefined): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/dashboard";
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; mode?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  if (await getSessionUser()) redirect(next);
  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <h1 className="font-serif text-3xl font-semibold">Welcome to Lumenous</h1>
      <p className="mt-2 text-muted">
        Reading is open to everyone. An account keeps your progress, notes, highlights, plans, and study history — privately.
      </p>
      <LoginForm next={next} google={authProviders.google} initialMode={sp.mode === "signup" ? "signup" : "signin"} />
    </main>
  );
}
