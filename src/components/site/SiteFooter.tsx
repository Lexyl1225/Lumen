import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-rule">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>A study aid, not a pastor, doctor, or a replacement for the text.</p>
        <p>
          Public-domain Scripture texts only.{" "}
          <Link href="/about" className="underline underline-offset-2 hover:text-ink">
            Sources &amp; licenses
          </Link>
        </p>
      </div>
    </footer>
  );
}
