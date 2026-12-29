import { expect, test } from "bun:test";
import { ref } from "vue";

import { emptyMessages } from "../src/core/i18n/empty_messages";
import { emptyListText } from "../src/core/ui/empty_list_text";

test("an empty list says whether a filter hides the rows", () => {
  const hasActiveFilters = ref(false);
  const text = () =>
    emptyListText((key) => key, { hasActiveFilters }, "no match", "none yet");
  expect(text()).toBe("none yet");
  hasActiveFilters.value = true;
  expect(text()).toBe("no match");
});

test("every list that can be filtered names a text for no rows at all", async () => {
  const used = new Set<string>();
  const root = `${import.meta.dir}/../src/features`;
  for await (const file of new Bun.Glob("**/*.vue").scan(root)) {
    const source = await Bun.file(`${root}/${file}`).text();
    for (const [key] of source.matchAll(/empty\.\w+(?=["'])/g)) used.add(key);
  }
  for (const texts of Object.values(emptyMessages)) {
    expect(Object.keys(texts).sort()).toEqual(
      [...used].filter((key) => key in emptyMessages.en).sort()
    );
  }
  expect(used.size).toBeGreaterThanOrEqual(20);
});
