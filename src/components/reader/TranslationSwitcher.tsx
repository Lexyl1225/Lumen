"use client";

import { useRouter } from "next/navigation";
import { Select } from "@/components/ui/input";

interface Option {
  slug: string;
  shortName: string;
  name: string;
}

/** Switch translation (same chapter) and pick an optional parallel translation. */
export function TranslationSwitcher({
  translations,
  current,
  parallel,
  osis,
  chapter,
}: {
  translations: Option[];
  current: string;
  parallel: string | null;
  osis: string;
  chapter: number;
}) {
  const router = useRouter();
  const go = (slug: string, par: string | null) => {
    const q = par && par !== slug ? `?parallel=${par}` : "";
    router.push(`/read/${slug}/${osis}/${chapter}${q}`);
  };

  return (
    <div className="flex items-center gap-2">
      <label className="sr-only" htmlFor="translation-select">
        Translation
      </label>
      <Select
        id="translation-select"
        value={current}
        onChange={(e) => go(e.target.value, parallel)}
        className="w-auto min-w-20 py-1 text-sm font-medium"
      >
        {translations.map((t) => (
          <option key={t.slug} value={t.slug}>
            {t.shortName}
          </option>
        ))}
      </Select>
      <label className="sr-only" htmlFor="parallel-select">
        Parallel translation
      </label>
      <Select
        id="parallel-select"
        value={parallel ?? ""}
        onChange={(e) => go(current, e.target.value || null)}
        className="w-auto py-1 text-sm"
      >
        <option value="">Parallel: off</option>
        {translations
          .filter((t) => t.slug !== current)
          .map((t) => (
            <option key={t.slug} value={t.slug}>
              + {t.shortName}
            </option>
          ))}
      </Select>
    </div>
  );
}
