import { describe, expect, test } from "bun:test";

import {
  bibleNoteCommandTargetsSelection,
  bibleNoteFilterSnapshot,
  createBibleNoteFilterForm,
  sameBibleNoteFilters
} from "../src/features/bible-notes/bible_note_workspace_models";
import { bibleNoteStatusTone } from "../src/features/bible-notes/bible_note_presenters";

describe("Bible note workspace models", () => {
  test("normalizes an immutable filter snapshot", () => {
    const filters = createBibleNoteFilterForm();
    filters.query = "  hope  ";
    filters.bookId = "rom";
    filters.chapter = 8;
    const snapshot = bibleNoteFilterSnapshot(filters);

    filters.query = "grace";

    expect(snapshot.query).toBe("hope");
    expect(snapshot).toMatchObject({ bookId: "rom", chapter: 8 });
    filters.bookId = "";
    expect(bibleNoteFilterSnapshot(filters).chapter).toBe(0);
    expect(snapshot.limit).toBe(100);
    expect(sameBibleNoteFilters(snapshot, { ...snapshot })).toBe(true);
  });

  test("accepts moderation results only for the active backend note id", () => {
    expect(bibleNoteCommandTargetsSelection("note_1", "note_1")).toBe(true);
    expect(bibleNoteCommandTargetsSelection("note_2", "note_1")).toBe(false);
    expect(bibleNoteCommandTargetsSelection(null, "note_1")).toBe(false);
  });

  test("maps canonical note states to stable status badge tones", () => {
    expect(bibleNoteStatusTone("published")).toBe("success");
    expect(bibleNoteStatusTone("hidden")).toBe("warning");
    expect(bibleNoteStatusTone("deleted")).toBe("neutral");
  });
});
