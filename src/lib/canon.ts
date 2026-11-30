/**
 * Static canon knowledge: OSIS ids, display names, and the explicit alias map
 * the reference parser uses. Pure data — safe for client, server, and scripts.
 *
 * Chapter counts here are only the Protestant defaults (used to seed reading
 * plans). Validation of a reference always uses the chapter map loaded from
 * the database for the active translation.
 */

export type Testament = "OT" | "NT" | "DC";

export interface CanonBook {
  osis: string;
  name: string;
  testament: Testament;
  /** Chapter count in the 66-book Protestant canon (deuterocanon: Catholic count). */
  chapters: number;
  /** Normalized aliases: lowercase, no spaces or periods, numeric prefix as a digit. */
  aliases: string[];
}

export const CANON: CanonBook[] = [
  { osis: "Gen", name: "Genesis", testament: "OT", chapters: 50, aliases: ["genesis", "gen", "ge", "gn"] },
  { osis: "Exod", name: "Exodus", testament: "OT", chapters: 40, aliases: ["exodus", "exod", "exo", "ex"] },
  { osis: "Lev", name: "Leviticus", testament: "OT", chapters: 27, aliases: ["leviticus", "lev", "le", "lv"] },
  { osis: "Num", name: "Numbers", testament: "OT", chapters: 36, aliases: ["numbers", "num", "nu", "nm", "nb"] },
  { osis: "Deut", name: "Deuteronomy", testament: "OT", chapters: 34, aliases: ["deuteronomy", "deut", "de", "dt"] },
  { osis: "Josh", name: "Joshua", testament: "OT", chapters: 24, aliases: ["joshua", "josh", "jos", "jsh", "josue"] },
  { osis: "Judg", name: "Judges", testament: "OT", chapters: 21, aliases: ["judges", "judg", "jdg", "jg", "jdgs"] },
  { osis: "Ruth", name: "Ruth", testament: "OT", chapters: 4, aliases: ["ruth", "rut", "ru", "rth"] },
  { osis: "1Sam", name: "1 Samuel", testament: "OT", chapters: 31, aliases: ["1samuel", "1sam", "1sa", "1sm", "1s"] },
  { osis: "2Sam", name: "2 Samuel", testament: "OT", chapters: 24, aliases: ["2samuel", "2sam", "2sa", "2sm", "2s"] },
  { osis: "1Kgs", name: "1 Kings", testament: "OT", chapters: 22, aliases: ["1kings", "1kgs", "1ki", "1kg", "1kin"] },
  { osis: "2Kgs", name: "2 Kings", testament: "OT", chapters: 25, aliases: ["2kings", "2kgs", "2ki", "2kg", "2kin"] },
  { osis: "1Chr", name: "1 Chronicles", testament: "OT", chapters: 29, aliases: ["1chronicles", "1chr", "1ch", "1chron", "1paralipomenon"] },
  { osis: "2Chr", name: "2 Chronicles", testament: "OT", chapters: 36, aliases: ["2chronicles", "2chr", "2ch", "2chron", "2paralipomenon"] },
  { osis: "Ezra", name: "Ezra", testament: "OT", chapters: 10, aliases: ["ezra", "ezr"] },
  { osis: "Neh", name: "Nehemiah", testament: "OT", chapters: 13, aliases: ["nehemiah", "neh", "ne"] },
  { osis: "Esth", name: "Esther", testament: "OT", chapters: 10, aliases: ["esther", "esth", "est", "es"] },
  { osis: "Job", name: "Job", testament: "OT", chapters: 42, aliases: ["job", "jb"] },
  { osis: "Ps", name: "Psalms", testament: "OT", chapters: 150, aliases: ["psalms", "psalm", "ps", "psa", "pss", "psm", "pslm"] },
  { osis: "Prov", name: "Proverbs", testament: "OT", chapters: 31, aliases: ["proverbs", "prov", "pro", "prv", "pr"] },
  { osis: "Eccl", name: "Ecclesiastes", testament: "OT", chapters: 12, aliases: ["ecclesiastes", "eccl", "eccles", "ecc", "ec", "qoheleth"] },
  { osis: "Song", name: "Song of Solomon", testament: "OT", chapters: 8, aliases: ["songofsolomon", "songofsongs", "song", "sos", "canticles", "canticleofcanticles", "cant"] },
  { osis: "Isa", name: "Isaiah", testament: "OT", chapters: 66, aliases: ["isaiah", "isa", "is", "isaias"] },
  { osis: "Jer", name: "Jeremiah", testament: "OT", chapters: 52, aliases: ["jeremiah", "jer", "je", "jr", "jeremias"] },
  { osis: "Lam", name: "Lamentations", testament: "OT", chapters: 5, aliases: ["lamentations", "lam", "la"] },
  { osis: "Ezek", name: "Ezekiel", testament: "OT", chapters: 48, aliases: ["ezekiel", "ezek", "eze", "ezk", "ezechiel"] },
  { osis: "Dan", name: "Daniel", testament: "OT", chapters: 12, aliases: ["daniel", "dan", "da", "dn"] },
  { osis: "Hos", name: "Hosea", testament: "OT", chapters: 14, aliases: ["hosea", "hos", "ho", "osee"] },
  { osis: "Joel", name: "Joel", testament: "OT", chapters: 3, aliases: ["joel", "jl"] },
  { osis: "Amos", name: "Amos", testament: "OT", chapters: 9, aliases: ["amos", "am"] },
  { osis: "Obad", name: "Obadiah", testament: "OT", chapters: 1, aliases: ["obadiah", "obad", "ob", "oba", "abdias"] },
  { osis: "Jonah", name: "Jonah", testament: "OT", chapters: 4, aliases: ["jonah", "jon", "jnh", "jonas"] },
  { osis: "Mic", name: "Micah", testament: "OT", chapters: 7, aliases: ["micah", "mic", "mi", "micheas"] },
  { osis: "Nah", name: "Nahum", testament: "OT", chapters: 3, aliases: ["nahum", "nah", "na"] },
  { osis: "Hab", name: "Habakkuk", testament: "OT", chapters: 3, aliases: ["habakkuk", "hab", "hb", "habacuc"] },
  { osis: "Zeph", name: "Zephaniah", testament: "OT", chapters: 3, aliases: ["zephaniah", "zeph", "zep", "zp", "sophonias"] },
  { osis: "Hag", name: "Haggai", testament: "OT", chapters: 2, aliases: ["haggai", "hag", "hg", "aggeus"] },
  { osis: "Zech", name: "Zechariah", testament: "OT", chapters: 14, aliases: ["zechariah", "zech", "zec", "zc", "zacharias"] },
  { osis: "Mal", name: "Malachi", testament: "OT", chapters: 4, aliases: ["malachi", "mal", "ml", "malachias"] },

  { osis: "Tob", name: "Tobit", testament: "DC", chapters: 14, aliases: ["tobit", "tobias", "tob", "tb"] },
  { osis: "Jdt", name: "Judith", testament: "DC", chapters: 16, aliases: ["judith", "jdt", "jdth"] },
  { osis: "Wis", name: "Wisdom", testament: "DC", chapters: 19, aliases: ["wisdom", "wisdomofsolomon", "wis", "ws"] },
  { osis: "Sir", name: "Sirach", testament: "DC", chapters: 51, aliases: ["sirach", "ecclesiasticus", "sir", "ecclus"] },
  { osis: "Bar", name: "Baruch", testament: "DC", chapters: 6, aliases: ["baruch", "bar"] },
  { osis: "1Macc", name: "1 Maccabees", testament: "DC", chapters: 16, aliases: ["1maccabees", "1macc", "1mac", "1ma"] },
  { osis: "2Macc", name: "2 Maccabees", testament: "DC", chapters: 15, aliases: ["2maccabees", "2macc", "2mac", "2ma"] },

  { osis: "Matt", name: "Matthew", testament: "NT", chapters: 28, aliases: ["matthew", "matt", "mat", "mt"] },
  { osis: "Mark", name: "Mark", testament: "NT", chapters: 16, aliases: ["mark", "mrk", "mar", "mk", "mr"] },
  { osis: "Luke", name: "Luke", testament: "NT", chapters: 24, aliases: ["luke", "luk", "lk"] },
  { osis: "John", name: "John", testament: "NT", chapters: 21, aliases: ["john", "joh", "jhn", "jn"] },
  { osis: "Acts", name: "Acts", testament: "NT", chapters: 28, aliases: ["acts", "act", "ac"] },
  { osis: "Rom", name: "Romans", testament: "NT", chapters: 16, aliases: ["romans", "rom", "ro", "rm"] },
  { osis: "1Cor", name: "1 Corinthians", testament: "NT", chapters: 16, aliases: ["1corinthians", "1cor", "1co"] },
  { osis: "2Cor", name: "2 Corinthians", testament: "NT", chapters: 13, aliases: ["2corinthians", "2cor", "2co"] },
  { osis: "Gal", name: "Galatians", testament: "NT", chapters: 6, aliases: ["galatians", "gal", "ga"] },
  { osis: "Eph", name: "Ephesians", testament: "NT", chapters: 6, aliases: ["ephesians", "eph", "ephes"] },
  { osis: "Phil", name: "Philippians", testament: "NT", chapters: 4, aliases: ["philippians", "phil", "php", "pp"] },
  { osis: "Col", name: "Colossians", testament: "NT", chapters: 4, aliases: ["colossians", "col"] },
  { osis: "1Thess", name: "1 Thessalonians", testament: "NT", chapters: 5, aliases: ["1thessalonians", "1thess", "1thes", "1th"] },
  { osis: "2Thess", name: "2 Thessalonians", testament: "NT", chapters: 3, aliases: ["2thessalonians", "2thess", "2thes", "2th"] },
  { osis: "1Tim", name: "1 Timothy", testament: "NT", chapters: 6, aliases: ["1timothy", "1tim", "1ti", "1tm"] },
  { osis: "2Tim", name: "2 Timothy", testament: "NT", chapters: 4, aliases: ["2timothy", "2tim", "2ti", "2tm"] },
  { osis: "Titus", name: "Titus", testament: "NT", chapters: 3, aliases: ["titus", "tit"] },
  { osis: "Phlm", name: "Philemon", testament: "NT", chapters: 1, aliases: ["philemon", "philem", "phlm", "phm"] },
  { osis: "Heb", name: "Hebrews", testament: "NT", chapters: 13, aliases: ["hebrews", "heb"] },
  { osis: "Jas", name: "James", testament: "NT", chapters: 5, aliases: ["james", "jas", "jm"] },
  { osis: "1Pet", name: "1 Peter", testament: "NT", chapters: 5, aliases: ["1peter", "1pet", "1pe", "1pt", "1p"] },
  { osis: "2Pet", name: "2 Peter", testament: "NT", chapters: 3, aliases: ["2peter", "2pet", "2pe", "2pt", "2p"] },
  { osis: "1John", name: "1 John", testament: "NT", chapters: 5, aliases: ["1john", "1jn", "1jhn", "1jo", "1joh"] },
  { osis: "2John", name: "2 John", testament: "NT", chapters: 1, aliases: ["2john", "2jn", "2jhn", "2jo", "2joh"] },
  { osis: "3John", name: "3 John", testament: "NT", chapters: 1, aliases: ["3john", "3jn", "3jhn", "3jo", "3joh"] },
  { osis: "Jude", name: "Jude", testament: "NT", chapters: 1, aliases: ["jude", "jde"] },
  { osis: "Rev", name: "Revelation", testament: "NT", chapters: 22, aliases: ["revelation", "revelations", "rev", "re", "rv", "apocalypse"] },
];

/**
 * Abbreviations that plausibly mean more than one book. The parser refuses
 * them instead of guessing, so a citation can never land on the wrong book.
 */
export const AMBIGUOUS_ALIASES: Record<string, string[]> = {
  ju: ["Judg", "Jude"],
  jud: ["Judg", "Jude", "Jdt"],
  jd: ["Judg", "Jude", "Jdt"],
  jo: ["John", "Job", "Joel", "Jonah"],
  ph: ["Phil", "Phlm"],
  phi: ["Phil", "Phlm"],
  ma: ["Matt", "Mark", "Mal"],
  co: ["Col", "1Cor", "2Cor"],
  th: ["1Thess", "2Thess"],
  ti: ["1Tim", "2Tim", "Titus"],
  pe: ["1Pet", "2Pet"],
  ez: ["Ezra", "Ezek"],
  s: ["1Sam", "2Sam"],
};

export const BOOK_BY_OSIS: Record<string, CanonBook> = Object.fromEntries(CANON.map((b) => [b.osis, b]));

export const ALIAS_TO_OSIS: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const book of CANON) {
    for (const alias of [...book.aliases, book.osis.toLowerCase()]) {
      if (map[alias] && map[alias] !== book.osis) {
        throw new Error(`alias collision: ${alias} → ${map[alias]} and ${book.osis}`);
      }
      map[alias] = book.osis;
    }
  }
  return map;
})();

/**
 * Deuterocanonical chapters that live inside a shared book in Catholic editions
 * (the Greek additions to Esther, Susanna and Bel in Daniel).
 */
export const DEUTEROCANONICAL_PORTIONS: Record<string, number[]> = {
  Esth: [11, 12, 13, 14, 15, 16],
  Dan: [13, 14],
};

export function isDeuterocanonical(osis: string, chapter?: number): boolean {
  if (BOOK_BY_OSIS[osis]?.testament === "DC") return true;
  return chapter != null && (DEUTEROCANONICAL_PORTIONS[osis]?.includes(chapter) ?? false);
}

export function bookName(osis: string): string {
  return BOOK_BY_OSIS[osis]?.name ?? osis;
}

/** Protestant 66-book order, used for plans and as a default chapter map. */
export const PROTESTANT_CANON = CANON.filter((b) => b.testament !== "DC");
