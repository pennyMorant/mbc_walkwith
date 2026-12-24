import { describe, expect, test } from "bun:test";

const component = await Bun.file(
  new URL("../src/core/ui/AdminFilterActions.vue", import.meta.url)
).text();

describe("admin filter actions", () => {
  test("owns accessible responsive filter actions without query state", () => {
    expect(component).toContain('type="submit"');
    expect(component).toContain('type="button"');
    expect(component).toContain('icon="mdi-filter-check-outline"');
    expect(component).toContain(':aria-label="applyLabel"');
    expect(component).toContain("$emit('clear')");
    expect(component).toContain("admin-filter-actions--end");
    expect(component).toContain("@media (max-width: 420px)");
    expect(component).not.toContain("@/core/api");
    expect(component).not.toContain("defineModel");
  });

  test("is left only where a form still applies on submit", async () => {
    const paths = [
      "../src/features/settings/components/SettingsFiltersCard.vue"
    ];
    const sources = await Promise.all(
      paths.map((path) => Bun.file(new URL(path, import.meta.url)).text())
    );

    for (const source of sources) {
      expect(source).toContain("<AdminFilterActions");
      expect(source).toContain('@clear="');
      expect(source).toMatch(/@submit\.prevent|AdminFilterToolbar/);
    }
  });
});
