/**
 * Documented download script for the vendored corpus.
 *
 *   npm run bible:download            # kjv, web, asv, dra
 *   npm run bible:download -- kjv web # a subset
 *
 * Source: https://github.com/midvash/bible-data (code MIT, texts per metadata.json).
 * Each version's metadata.json is fetched FIRST and the text is only downloaded
 * when its license tag is public-domain or cc0. Anything else is skipped.
 *
 * This runs once at seed time. The running app never calls a Bible HTTP API.
 */
import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { ALLOWED_LICENSES, ALLOWED_SLUGS, FORBIDDEN_SLUGS, assertImportable, type DatasetMetadata } from "./lib/license";

const REPO_RAW = "https://raw.githubusercontent.com/midvash/bible-data/main";
const DATA_DIR = path.resolve(process.cwd(), "data", "bible");
const LICENSES_FILE = path.resolve(process.cwd(), "data", "licenses.json");

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GET ${url} → ${res.status}`);
  return (await res.json()) as T;
}

async function main() {
  const requested = process.argv.slice(2).filter((a) => !a.startsWith("-"));
  const slugs = requested.length ? requested : [...ALLOWED_SLUGS];

  let licenses: Record<string, unknown> = {};
  try {
    licenses = JSON.parse(await readFile(LICENSES_FILE, "utf8")).translations ?? {};
  } catch {
    /* first run */
  }

  for (const slug of slugs) {
    if (FORBIDDEN_SLUGS.has(slug.toLowerCase())) {
      console.error(`✗ ${slug}: copyrighted translation, refusing to download.`);
      continue;
    }
    const lang = "en";
    const base = `${REPO_RAW}/versions/${lang}/${slug}`;
    const metadata = await fetchJson<DatasetMetadata>(`${base}/metadata.json`);
    try {
      assertImportable(slug, metadata);
    } catch (err) {
      console.error(`✗ ${slug}: ${(err as Error).message} — skipped.`);
      continue;
    }

    const dir = path.join(DATA_DIR, slug);
    await mkdir(dir, { recursive: true });
    console.log(`↓ ${slug} (${metadata.name}, ${metadata.year}, ${metadata.license})`);
    const res = await fetch(`${base}/${slug}.json`);
    if (!res.ok) throw new Error(`GET ${slug}.json → ${res.status}`);
    const body = await res.text();
    JSON.parse(body); // fail fast on a truncated download
    await writeFile(path.join(dir, `${slug}.json`), body);
    await writeFile(path.join(dir, "metadata.json"), JSON.stringify(metadata, null, 2) + "\n");

    licenses[slug] = {
      name: metadata.name,
      year: metadata.year,
      license: metadata.license,
      licenseNote: metadata.licenseNote,
      sourceUrl: metadata.sourceUrl ?? `https://github.com/midvash/bible-data/tree/main/versions/${lang}/${slug}`,
      dataset: "https://github.com/midvash/bible-data",
      checkedAt: new Date().toISOString().slice(0, 10),
    };
    console.log(`✓ ${slug}: ${metadata.stats.books} books, ${metadata.stats.verses} verses`);
  }

  await mkdir(path.dirname(LICENSES_FILE), { recursive: true });
  await writeFile(
    LICENSES_FILE,
    JSON.stringify({ allowedLicenses: [...ALLOWED_LICENSES], translations: licenses }, null, 2) + "\n",
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
