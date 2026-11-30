/**
 * The legal gate for the corpus. Both the download and the import script call
 * assertImportable() — nothing reaches the database without passing it.
 */

export interface DatasetMetadata {
  slug: string;
  shortName: string;
  name: string;
  language: string;
  year: number;
  license: string;
  licenseNote?: string | null;
  attribution?: string | null;
  sourceUrl?: string | null;
  stats: { books: number; chapters: number; verses: number };
}

/** Only these license tags may ship. */
export const ALLOWED_LICENSES = new Set(["public-domain", "cc0"]);

/** The translations v1 imports. Adding one here still requires its metadata to pass. */
export const ALLOWED_SLUGS = ["kjv", "web", "asv", "dra"] as const;

/** Copyrighted modern translations. Never downloaded, never imported, whatever a metadata file claims. */
export const FORBIDDEN_SLUGS = new Set([
  "niv", "niv84", "niv2011", "esv", "nlt", "csb", "hcsb", "nasb", "nasb95", "nasb2020", "nabre", "nab",
  "tcb", "nkjv", "msg", "amp", "nrsv", "nrsvue", "rsv", "cev", "gnt", "ncv", "net", "lsb", "mev", "bsb-copyright",
]);

export const CANON_BY_SLUG: Record<string, "protestant" | "catholic"> = {
  kjv: "protestant",
  web: "protestant",
  asv: "protestant",
  dra: "catholic",
};

export function assertImportable(slug: string, metadata: DatasetMetadata): void {
  const s = slug.toLowerCase();
  if (FORBIDDEN_SLUGS.has(s)) throw new Error(`"${slug}" is a copyrighted translation`);
  if (metadata.slug !== slug) throw new Error(`metadata slug "${metadata.slug}" does not match "${slug}"`);
  if (!ALLOWED_LICENSES.has(metadata.license)) {
    throw new Error(`license "${metadata.license}" is not public-domain or cc0`);
  }
  if (!(s in CANON_BY_SLUG)) throw new Error(`"${slug}" has no canon mapping; add it deliberately`);
}
