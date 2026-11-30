import Link from "next/link";

export default function Forbidden() {
  return (
    <main className="mx-auto max-w-xl px-4 py-24 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">403</p>
      <h1 className="mt-2 font-serif text-3xl font-semibold">Not authorized</h1>
      <p className="mt-3 text-muted">Your account does not have access to this page.</p>
      <Link href="/" className="mt-6 inline-block font-semibold text-accent underline underline-offset-2">
        Back to reading
      </Link>
    </main>
  );
}
