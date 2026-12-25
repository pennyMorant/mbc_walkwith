import { describe, expect, it } from "vitest";

import { characterBoundary, excerpt } from "../src/shared/text/cut_text.js";
import { matchesSearch } from "../src/shared/text/search_text.js";

describe("matchesSearch", () => {
  it("finds text in one field, whatever its case", () => {
    expect(matchesSearch([null, "Grace Hall"], " grace h ")).toBe(true);
    expect(matchesSearch(["Grace", undefined], "hall")).toBe(false);
  });

  it("does not find text spread over two fields", () => {
    expect(matchesSearch(["Grace", "Hall"], "grace hall")).toBe(false);
  });

  it("matches every record without a query", () => {
    expect(matchesSearch([null], undefined)).toBe(true);
    expect(matchesSearch([], "  ")).toBe(true);
  });
});

describe("excerpt", () => {
  it("keeps a short text on one line", () => {
    expect(excerpt(" one\n two ", 10)).toBe("one two");
  });

  it("never cuts a character in half", () => {
    for (let before = 0; before < 10; before += 1) {
      const text = `${"a".repeat(before)}😀😀😀😀😀😀`;
      const cut = excerpt(text, 10);
      expect(cut.length).toBeLessThanOrEqual(10);
      expect(cut).not.toMatch(/\p{Surrogate}/u);
    }
    expect(excerpt("aaaaaa😀bbbbbbbb", 10)).toBe("aaaaaa...");
  });

  it("finds the boundary at or just before an index", () => {
    expect(characterBoundary("a😀b", 2)).toBe(1);
    expect(characterBoundary("a😀b", 3)).toBe(3);
    expect(characterBoundary("ab", 9)).toBe(9);
  });
});
