import { describe, expect, test } from "bun:test";

describe("admin metric grid", () => {
  test("owns presentation without owning feature state", async () => {
    const component = await Bun.file(
      new URL("../src/core/ui/AdminMetricGrid.vue", import.meta.url)
    ).text();

    expect(component).toContain("AdminMetricItem[]");
    expect(component).toContain("repeat(auto-fit, minmax(190px, 1fr))");
    expect(component).toContain("item.label");
    expect(component).toContain("item.value");
    expect(component).not.toContain("@/core/api/");
    expect(component).not.toContain("useAdminAuthStore");
  });

  test("a value has the card's full width, so an amount is not broken mid-number", async () => {
    const component = await Bun.file(
      new URL("../src/core/ui/AdminMetricGrid.vue", import.meta.url)
    ).text();
    const rule = (selector: string) => {
      const start = component.indexOf(`${selector} {`);
      return component.slice(start, component.indexOf("}", start));
    };

    expect(rule(".admin-metric-card")).toContain('grid-template-areas: "label icon" "value value"');
    expect(rule(".admin-metric-card__value")).toContain("grid-area: value");
    expect(rule(".admin-metric-card__value")).not.toContain("overflow-wrap: anywhere");
  });

  test("is reused by feature-owned summary projections", async () => {
    const paths = [
      "../src/features/ai/pages/AiManagementPage.vue",
      "../src/features/giving/components/GivingSummaryCards.vue"
    ];
    const sources = await Promise.all(
      paths.map((path) => Bun.file(new URL(path, import.meta.url)).text())
    );

    for (const source of sources) {
      expect(source).toContain('import AdminMetricGrid from "@/core/ui/AdminMetricGrid.vue"');
      expect(source).toContain("<AdminMetricGrid");
    }
  });
});
