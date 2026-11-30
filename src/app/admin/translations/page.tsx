import { ActionButton } from "@/components/ui/action-button";
import { setTranslationEnabled } from "@/server/admin/actions";
import { getTranslationsAdmin } from "@/server/admin/queries";
import { requirePagePermission } from "@/server/auth";

export const runtime = "nodejs";

export default async function AdminTranslations() {
  await requirePagePermission("translations.manage", "/admin/translations");
  const rows = await getTranslationsAdmin();
  return (
    <section>
      <p className="max-w-2xl text-sm text-muted">
        Corpora are ingested only by <code>npm run bible:import</code>, which refuses any text whose metadata is not public domain or
        CC0. There is no upload here by design. You can hide or show an imported translation.
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[48rem] text-left text-sm">
          <thead className="border-b border-rule text-xs uppercase tracking-wider text-muted">
            <tr>
              <th className="py-2 pr-3">Translation</th>
              <th className="py-2 pr-3">License</th>
              <th className="py-2 pr-3">Canon</th>
              <th className="py-2 pr-3 text-right">Books</th>
              <th className="py-2 pr-3 text-right">Verses</th>
              <th className="py-2 pr-3 text-right">Embedded</th>
              <th className="py-2">Visibility</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {rows.map((t) => (
              <tr key={t.slug}>
                <td className="py-2 pr-3">
                  <div className="font-medium">
                    {t.name} ({t.shortName}, {t.year})
                  </div>
                  <a href={t.sourceUrl} className="text-xs text-muted underline" rel="noopener noreferrer">
                    {t.sourceUrl}
                  </a>
                </td>
                <td className="py-2 pr-3">{t.license}</td>
                <td className="py-2 pr-3">
                  {t.canon}
                  {t.deuteroBooks ? ` (+${t.deuteroBooks} DC)` : ""}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">{t.books}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{t.verses.toLocaleString()}</td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {t.verses ? `${Math.round((t.embedded / t.verses) * 100)}%` : "—"}
                </td>
                <td className="py-2">
                  <ActionButton
                    action={setTranslationEnabled}
                    input={{ slug: t.slug, enabled: !t.enabled }}
                    size="sm"
                    variant={t.enabled ? "quiet" : "primary"}
                    className="min-h-11"
                  >
                    {t.enabled ? "Enabled · hide" : "Hidden · enable"}
                  </ActionButton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
