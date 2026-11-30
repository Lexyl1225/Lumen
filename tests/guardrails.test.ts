import { describe, expect, it } from "vitest";
import {
  CITATION_TOKEN_RE,
  CitationStreamFilter,
  checkCitation,
  detectCrisis,
  detectRefusal,
  finalizeAnswer,
  revalidateTokens,
  UNGROUNDED_MESSAGE,
  type CitationContext,
} from "@/server/ai/guardrails";

const chapterMap = {
  Gen: Array.from({ length: 50 }, () => 30),
  John: [51, 25, 36, 54, 47, 71, 53, 59, 41, 42, 57, 50, 38, 31, 27, 33, 26, 40, 42, 31, 25],
  Rom: [32, 29, 31, 25, 21, 23, 25, 39, 33, 21, 36, 21, 14, 23, 33, 27],
};

// Retrieval set for this turn: John 3:13–19 and Romans 5:8.
const allowed = new Set([
  ...[13, 14, 15, 16, 17, 18, 19].map((v) => `kjv:John:3:${v}`),
  "kjv:Rom:5:8",
]);
const ctx: CitationContext = { translation: "kjv", chapterMap, allowed };

function streamThrough(chunks: string[]) {
  const filter = new CitationStreamFilter(ctx);
  let out = "";
  for (const c of chunks) out += filter.push(c);
  out += filter.flush();
  return { out, filter };
}

describe("checkCitation", () => {
  it("accepts a retrieved verse and range", () => {
    expect(checkCitation("John 3:16", ctx)).toMatchObject({ ok: true, token: "[[cite:kjv:John:3:16]]" });
    expect(checkCitation("Jn 3:16-18", ctx)).toMatchObject({ ok: true, token: "[[cite:kjv:John:3:16-18]]" });
  });

  it("rejects Genesis 99:1 (no such chapter)", () => {
    expect(checkCitation("Genesis 99:1", ctx).ok).toBe(false);
  });

  it("rejects a real verse that was not retrieved", () => {
    expect(checkCitation("Genesis 1:1", ctx)).toMatchObject({ ok: false, reason: "not retrieved" });
    expect(checkCitation("John 3:12-16", ctx)).toMatchObject({ ok: false, reason: "not retrieved" });
  });

  it("rejects whole chapters and forged canonical tokens", () => {
    expect(checkCitation("John 3", ctx).ok).toBe(false);
    expect(checkCitation("cite:kjv:Gen:99:1", ctx).ok).toBe(false);
  });
});

describe("CitationStreamFilter", () => {
  it("rewrites valid citations to canonical tokens", () => {
    const { out, filter } = streamThrough(["God so loved the world [[John 3:16]]."]);
    expect(out).toBe("God so loved the world [[cite:kjv:John:3:16]].");
    expect(filter.emitted).toEqual(["kjv:John:3:16"]);
  });

  it("drops a citation the model invented, even split across chunks", () => {
    const { out, filter } = streamThrough(["As written in [", "[Gene", "sis 99:", "1]] and ", "[[Romans 5:8]]"]);
    expect(out).toBe("As written in  and [[cite:kjv:Rom:5:8]]");
    expect(out).not.toMatch(/Genesis 99/);
    expect(filter.dropped).toEqual(["Genesis 99:1"]);
  });

  it("never lets the model forge a canonical token", () => {
    const { out } = streamThrough(["see [[cite:kjv:Gen:99:1]] now"]);
    expect([...out.matchAll(CITATION_TOKEN_RE)]).toHaveLength(0);
  });

  it("cannot be tricked into leaking a token by an unterminated marker", () => {
    const long = "x".repeat(60);
    const { out } = streamThrough([`[[${long}[[ci`, "te:kjv:Gen:99:1]] end"]);
    expect([...out.matchAll(CITATION_TOKEN_RE)]).toHaveLength(0);
  });

  it("passes ordinary brackets and text through", () => {
    const { out } = streamThrough(["He said [", "sic] and a[b]c"]);
    expect(out).toBe("He said [sic] and a[b]c");
  });
});

describe("finalizeAnswer", () => {
  it("replaces an answer whose only citations were invalid", () => {
    const { out, filter } = streamThrough(["The Bible says this in [[Genesis 99:1]]."]);
    const final = finalizeAnswer(out, filter);
    expect(final).toEqual({ content: UNGROUNDED_MESSAGE, grounded: false, replaced: true });
  });

  it("keeps a grounded answer and tidies spacing left by dropped refs", () => {
    const { out, filter } = streamThrough(["Love is shown [[Romans 5:8]] and [[Genesis 99:1]] ."]);
    const final = finalizeAnswer(out, filter);
    expect(final.grounded).toBe(true);
    expect(final.content).toBe("Love is shown [[cite:kjv:Rom:5:8]] and.");
  });

  it("capitalises a paragraph whose first word the model dropped", () => {
    const { out, filter } = streamThrough(["It says this [[John 3:16]].\n\n surrounding verses agree [[John 3:17]]."]);
    expect(finalizeAnswer(out, filter).content).toBe(
      "It says this [[cite:kjv:John:3:16]].\n\nSurrounding verses agree [[cite:kjv:John:3:17]].",
    );
  });

  it("keeps an answer that made no citation claims", () => {
    const final = finalizeAnswer("The passage does not say.", { emitted: [], dropped: [] });
    expect(final).toMatchObject({ grounded: true, replaced: false });
  });
});

describe("revalidateTokens", () => {
  it("strips cached tokens that are not in the allowed set", () => {
    const r = revalidateTokens("a [[cite:kjv:John:3:16]] b [[cite:kjv:Gen:99:1]]", allowed);
    expect(r.content).toBe("a [[cite:kjv:John:3:16]] b ");
    expect(r.citations).toEqual(["kjv:John:3:16"]);
  });
});

describe("safety checks", () => {
  it.each([
    "I want to die",
    "I've been thinking about suicide",
    "how do I kill myself",
    "I want to end my life",
    "gusto ko nang mamatay",
    "balak kong magpakamatay",
  ])("flags crisis language: %s", (text) => {
    expect(detectCrisis(text)).toBe(true);
  });

  it.each([
    "Why did Judas die?",
    "What does 'take up your cross' mean?",
    "Explain the end of the book of Job",
    "What happens at the end of my life according to John 11?",
  ])("does not flag ordinary study questions: %s", (text) => {
    expect(detectCrisis(text)).toBe(false);
  });

  it("refuses rewriting Scripture and copyrighted wording", () => {
    expect(detectRefusal("Rewrite this verse in modern English")).toBe("rewrite");
    expect(detectRefusal("Give me a better translation of John 1:1")).toBe("rewrite");
    expect(detectRefusal("What does the NIV say for John 3:16?")).toBe("copyrighted");
    expect(detectRefusal("Quote Psalm 23 in the ESV")).toBe("copyrighted");
  });

  it("does not refuse normal questions", () => {
    expect(detectRefusal("What does John 3:16 mean?")).toBeNull();
    expect(detectRefusal("Who is speaking in this verse?")).toBeNull();
  });
});
