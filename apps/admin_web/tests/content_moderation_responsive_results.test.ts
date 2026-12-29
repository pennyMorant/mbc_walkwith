import { describe, expect, test } from "bun:test";

const bibleNotes = await Bun.file(
  new URL("../src/features/bible-notes/components/BibleNoteResults.vue", import.meta.url)
).text();

describe("content moderation responsive results", () => {
  test("projects the same Bible note records into desktop and mobile views", () => {
    expect(bibleNotes).toContain("AdminResponsiveTable");
    expect(bibleNotes).toContain('<template #desktop>');
    expect(bibleNotes).toContain('<template #mobile>');
    expect(bibleNotes).not.toContain("d-none d-md-block");
    expect(bibleNotes).not.toContain("d-md-none");
    expect(bibleNotes.match(/v-for="note in notes"/g)).toHaveLength(2);
    expect(bibleNotes).toContain("$emit('open', note)");
    expect(bibleNotes).toContain("AdminDataState");
    expect(bibleNotes).toContain("$emit('retry')");
    expect(bibleNotes).not.toContain("@/core/api");
  });
});
