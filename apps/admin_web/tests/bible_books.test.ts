import { expect, test } from "bun:test";

import appNames from "./fixtures/bible_book_names.json";
import {
  bibleBooks,
  bibleVerseName,
  parseVerseId
} from "../src/core/i18n/bible_books";

// The names in the App's Bible texts (`bible_content/sources` in its
// repository): a verse has the same name in the admin and in the App.
test("names the books as the App's Bible texts do", () => {
  expect(bibleBooks("zh-Hans")).toEqual(appNames["zh-Hans"]);
  expect(bibleBooks("zh-Hant")).toEqual(appNames["zh-Hant"]);
  expect(bibleBooks("es").map(({ id, name }) => ({ id, name }))).toEqual(appNames.es);
});

test("reads and names a verse id", () => {
  expect(parseVerseId("rom.8.28")).toEqual({ bookId: "rom", chapter: 8, verse: 28 });
  for (const other of ["", "rom", "rom.8", "rom.8.x", "rom.8.28.1", "abc.1.1", "rom.0.1"]) {
    expect(parseVerseId(other)).toBeNull();
  }
  expect(bibleVerseName(parseVerseId("rom.8.28")!, "en")).toBe("Romans 8:28");
  expect(bibleVerseName(parseVerseId("rom.8.28")!, "zh-Hans")).toBe("罗马书 8:28");
  expect(bibleVerseName({ bookId: "old", chapter: 1, verse: 2 }, "en")).toBe("old 1:2");
});
