import { describe, expect, test } from "bun:test";
import { ref } from "vue";

import { useFollowedTitle } from "../src/core/ui/use_followed_title";

describe("content chosen by name", () => {
  test("gives the form its title until one is written by hand", () => {
    const form = ref({ title: "" });
    const chosen = useFollowedTitle(form);
    chosen("Foundations of Faith");
    expect(form.value.title).toBe("Foundations of Faith");
    chosen("Church Life");
    expect(form.value.title).toBe("Church Life");
    form.value.title = "Read this first";
    chosen("Foundations of Faith");
    expect(form.value.title).toBe("Read this first");
  });
});

// Ids of these records are internal; a reader is shown a name.
test("no page writes a raw id into its text", async () => {
  const root = new URL("../src/features/", import.meta.url).pathname;
  const found: string[] = [];
  for await (const path of new Bun.Glob("**/*.vue").scan(root)) {
    const source = await Bun.file(root + path).text();
    for (const [text] of source.matchAll(/\{\{\s*(?:\w+\.)*(?:id|userId|questionId|referenceId|materialId|stageId|sermonId|groupId)\s*\}\}/g)) {
      found.push(`${path}: ${text}`);
    }
    for (const [text] of source.matchAll(/\|\|\s*(?:\w+\.)+(?:id|userId|stageId)\b\s*(?:\}\}|\|\|)/g)) {
      found.push(`${path}: ${text}`);
    }
  }
  expect(found).toEqual([]);
});
