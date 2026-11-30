import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-4 py-24 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">404</p>
      <h1 className="mt-2 font-serif text-3xl font-semibold">Not found</h1>
      <p className="mt-3 text-muted">
        That page, book, or chapter isn’t here. Some books exist only in some translations — the book list in the reader shows what
        each translation contains.
      </p>
      <div className="mt-6 flex justify-center gap-4">
        <Link href="/read" className="font-semibold text-accent underline underline-offset-2">
          Open the reader
        </Link>
        <Link href="/search" className="font-semibold text-accent underline underline-offset-2">
          Search
        </Link>
      </div>
    </main>
  );
}
