import type { Metadata } from "next";
import { getEnabledTranslations } from "@/server/bible/queries";

export const runtime = "nodejs";
export const metadata: Metadata = { title: "Sources & licenses · Lumen" };

export default async function AboutPage() {
  const translations = await getEnabledTranslations();
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="font-serif text-3xl font-semibold">Sources &amp; licenses</h1>
      <p className="mt-4 leading-relaxed text-ink-soft">
        Lumenous carries only Bible texts whose bundled metadata declares them public domain. They were imported once, at
        seed time, from the open{" "}
        <a href="https://github.com/midvash/bible-data" className="text-accent underline underline-offset-2" rel="noopener noreferrer">
          midvash/bible-data
        </a>{" "}
        dataset after checking each license file. Reading a chapter never calls a third-party Bible service.
      </p>
      <p className="mt-3 leading-relaxed text-ink-soft">
        Copyrighted modern translations (NIV, ESV, NLT, CSB, NASB, NABRE and others) are not included, and the study aid will
        not reproduce or imitate their wording.
      </p>

      <ul className="mt-8 flex flex-col gap-4">
        {translations.map((t) => (
          <li key={t.slug} className="rounded-lg border border-rule bg-surface p-4">
            <h2 className="font-semibold">
              {t.name} <span className="text-muted">({t.shortName})</span>
            </h2>
            <dl className="mt-2 grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted">Year</dt>
              <dd>{t.year}</dd>
              <dt className="text-muted">License</dt>
              <dd>
                {t.license === "public-domain" ? "Public domain" : t.license}
                {t.licenseNote ? ` — ${t.licenseNote}` : ""}
              </dd>
              <dt className="text-muted">Canon</dt>
              <dd>{t.canon === "catholic" ? "Catholic" : "Protestant"}</dd>
              <dt className="text-muted">Verses</dt>
              <dd>{t.verseCount.toLocaleString()}</dd>
              <dt className="text-muted">Source</dt>
              <dd className="break-all">
                <a href={t.sourceUrl} className="underline underline-offset-2" rel="noopener noreferrer">
                  {t.sourceUrl}
                </a>
              </dd>
            </dl>
            {t.slug === "dra" ? (
              <p className="mt-3 text-sm text-muted">
                This edition of the dataset includes the deuterocanonical chapters of Esther (11–16) and Daniel (13–14), and uses
                the Vulgate numbering of the Psalms. It does not include Tobit, Judith, Wisdom, Sirach, Baruch, or 1–2 Maccabees,
                so those books are not offered.
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </main>
  );
}
