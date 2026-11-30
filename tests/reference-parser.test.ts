import { describe, expect, it } from "vitest";
import {
  expandRef,
  extractReferences,
  formatRef,
  parseReference,
  refKey,
  resolveBook,
  type ChapterMap,
} from "@/lib/reference-parser";

// A small chapter map with real KJV verse counts for the books under test.
const map: ChapterMap = {
  Gen: Array.from({ length: 50 }, (_, i) => (i === 0 ? 31 : 30)),
  Ps: Array.from({ length: 150 }, (_, i) => (i === 22 ? 6 : i === 118 ? 176 : 10)),
  John: [51, 25, 36, 54, 47, 71, 53, 59, 41, 42, 57, 50, 38, 31, 27, 33, 26, 40, 42, 31, 25],
  "1Cor": [31, 16, 23, 21, 13, 20, 40, 13, 27, 33, 34, 31, 13, 40, 58, 24],
  "1John": [10, 29, 24, 21, 21],
  "2Kgs": Array.from({ length: 25 }, () => 20),
  Jude: [25],
  Song: [17, 17, 11, 16, 16, 13, 13, 14],
  Rom: [32, 29, 31, 25, 21, 23, 25, 39, 33, 21, 36, 21, 14, 23, 33, 27],
};

function single(input: string) {
  const r = parseReference(input, { chapterMap: map });
  if (!r.ok) throw new Error(r.errors.map((e) => e.message).join("; "));
  expect(r.refs).toHaveLength(1);
  return r.refs[0];
}

describe("book resolution", () => {
  it.each([
    ["John", "John"],
    ["jn", "John"],
    ["JHN", "John"],
    ["Jn.", "John"],
    ["Psalm", "Ps"],
    ["psalms", "Ps"],
    ["1 Cor", "1Cor"],
    ["1cor", "1Cor"],
    ["I Corinthians", "1Cor"],
    ["II Kings", "2Kgs"],
    ["2 Kgs", "2Kgs"],
    ["III John", "3John"],
    ["First John", "1John"],
    ["1st John", "1John"],
    ["Song of Solomon", "Song"],
    ["Song of Songs", "Song"],
    ["Isaiah", "Isa"],
    ["Tobit", "Tob"],
    ["Sirach", "Sir"],
    ["Ecclesiasticus", "Sir"],
    ["Rev", "Rev"],
  ])("%s → %s", (input, osis) => {
    expect(resolveBook(input)).toEqual({ kind: "book", osis });
  });

  it("refuses ambiguous abbreviations instead of guessing", () => {
    expect(resolveBook("Jud").kind).toBe("ambiguous");
    expect(resolveBook("Jo").kind).toBe("ambiguous");
    expect(resolveBook("Ph").kind).toBe("ambiguous");
  });

  it("does not resolve unknown names", () => {
    expect(resolveBook("Hezekiah").kind).toBe("unknown");
    expect(resolveBook("Mormon").kind).toBe("unknown");
  });
});

describe("parseReference", () => {
  it("parses a single verse", () => {
    expect(single("John 3:16")).toEqual({ osis: "John", chapter: 3, verseStart: 16, chapterEnd: 3, verseEnd: 16 });
  });

  it("parses an abbreviated verse range", () => {
    expect(single("Jn 3:16-18")).toEqual({ osis: "John", chapter: 3, verseStart: 16, chapterEnd: 3, verseEnd: 18 });
  });

  it("accepts an en dash", () => {
    expect(single("John 3:16–18").verseEnd).toBe(18);
  });

  it("parses a whole chapter", () => {
    expect(single("1 Cor 13")).toEqual({ osis: "1Cor", chapter: 13, verseStart: null, chapterEnd: 13, verseEnd: null });
    expect(single("Psalm 23")).toEqual({ osis: "Ps", chapter: 23, verseStart: null, chapterEnd: 23, verseEnd: null });
  });

  it("parses a chapter range and a cross-chapter verse range", () => {
    expect(single("John 3-4")).toMatchObject({ chapter: 3, chapterEnd: 4, verseStart: null });
    expect(single("John 3:16-4:2")).toEqual({ osis: "John", chapter: 3, verseStart: 16, chapterEnd: 4, verseEnd: 2 });
  });

  it("is case-insensitive and tolerates spacing", () => {
    expect(single("  jOHN   3 : 16 ")).toMatchObject({ osis: "John", chapter: 3, verseStart: 16 });
  });

  it("handles Roman numeral prefixes", () => {
    expect(single("II Kings 2:11")).toMatchObject({ osis: "2Kgs", chapter: 2, verseStart: 11 });
    expect(single("I John 4:8")).toMatchObject({ osis: "1John", chapter: 4, verseStart: 8 });
  });

  it("treats a bare number in a single-chapter book as a verse", () => {
    expect(single("Jude 3")).toEqual({ osis: "Jude", chapter: 1, verseStart: 3, chapterEnd: 1, verseEnd: 3 });
    expect(single("Jude 1")).toMatchObject({ verseStart: null });
    expect(single("Jude 1:24-25")).toMatchObject({ verseStart: 24, verseEnd: 25 });
  });

  it("splits multiple references on ; and carries the book forward", () => {
    const r = parseReference("John 3:16; 1 Cor 13; Psalm 23", { chapterMap: map });
    expect(r.ok).toBe(true);
    expect(r.refs.map(refKey)).toEqual(["John 3:16", "1Cor 13", "Ps 23"]);

    const carried = parseReference("John 3:16; 4:1", { chapterMap: map });
    expect(carried.refs.map(refKey)).toEqual(["John 3:16", "John 4:1"]);
  });

  it("rejects out-of-range chapters using the chapter map", () => {
    const r = parseReference("Genesis 99:1", { chapterMap: map });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0].reason).toBe("chapter_out_of_range");
  });

  it("rejects out-of-range verses using the chapter map", () => {
    const r = parseReference("John 3:37", { chapterMap: map });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0].reason).toBe("verse_out_of_range");
    expect(parseReference("John 3:36", { chapterMap: map }).ok).toBe(true);
  });

  it("rejects books missing from the active translation", () => {
    const r = parseReference("Tobit 1:1", { chapterMap: map });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0].reason).toBe("book_not_in_translation");
  });

  it("rejects backwards ranges, ambiguous books, and garbage", () => {
    const back = parseReference("John 3:18-16", { chapterMap: map });
    expect(!back.ok && back.errors[0].reason).toBe("reversed_range");
    const amb = parseReference("Jud 1:3", { chapterMap: map });
    expect(!amb.ok && amb.errors[0].reason).toBe("ambiguous_book");
    expect(parseReference("hello world", { chapterMap: map }).ok).toBe(false);
    expect(parseReference("", { chapterMap: map }).ok).toBe(false);
  });

  it("keeps the valid refs when one segment fails", () => {
    const r = parseReference("John 3:16; Genesis 99", { chapterMap: map });
    expect(r.ok).toBe(false);
    expect(r.refs.map(refKey)).toEqual(["John 3:16"]);
  });
});

describe("extractReferences", () => {
  it("finds references inside a question", () => {
    const refs = extractReferences("What does john 3:16 mean, and how does it relate to Rom 5:8?", { chapterMap: map });
    expect(refs.map(refKey)).toEqual(["John 3:16", "Rom 5:8"]);
  });

  it("finds whole chapters and numbered books", () => {
    const refs = extractReferences("Compare Psalm 23 with 1 Cor 13 please", { chapterMap: map });
    expect(refs.map(refKey)).toEqual(["Ps 23", "1Cor 13"]);
  });

  it("skips invalid and ambiguous candidates", () => {
    expect(extractReferences("Genesis 99:1 says what?", { chapterMap: map })).toEqual([]);
    expect(extractReferences("Jud 3 and Jo 2", { chapterMap: map })).toEqual([]);
  });

  it("ignores prose that only looks like a short abbreviation", () => {
    expect(extractReferences("is 5 enough? am 3 late?", { chapterMap: map })).toEqual([]);
  });

  it("deduplicates", () => {
    expect(extractReferences("John 3:16 and again John 3:16", { chapterMap: map })).toHaveLength(1);
  });
});

describe("formatting and expansion", () => {
  it("formats display labels", () => {
    expect(formatRef(single("Jn 3:16-18"))).toBe("John 3:16–18");
    expect(formatRef(single("1 cor 13"))).toBe("1 Corinthians 13");
    expect(formatRef(single("John 3:16-4:2"))).toBe("John 3:16–4:2");
  });

  it("expands ranges into verses", () => {
    expect(expandRef(single("John 3:35-4:2"), map)).toEqual([
      { chapter: 3, verse: 35 },
      { chapter: 3, verse: 36 },
      { chapter: 4, verse: 1 },
      { chapter: 4, verse: 2 },
    ]);
    expect(expandRef(single("Psalm 23"), map)).toHaveLength(6);
  });
});
