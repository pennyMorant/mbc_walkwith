import { describe, expect, test } from "bun:test";

const read = (path: string) => Bun.file(new URL(path, import.meta.url)).text();

describe("admin stat group", () => {
  test("owns presentation without owning feature state", async () => {
    const component = await read("../src/core/ui/AdminStatGroup.vue");

    expect(component).toContain("items: AdminStatItem[]");
    expect(component).toContain("item.label");
    expect(component).toContain("item.value");
    expect(component).not.toContain("@/core/api/");
    expect(component).not.toContain("useAdminAuthStore");
  });

  test("figures share one bordered row and carry no icons", async () => {
    const component = await read("../src/core/ui/AdminStatGroup.vue");
    const rule = (selector: string) => {
      const start = component.indexOf(`${selector} {`);
      return component.slice(start, component.indexOf("}", start));
    };

    expect(rule(".admin-stat-group")).toContain("gap: 1px");
    expect(rule(".admin-stat-group")).toContain("border: 1px solid var(--mbc-line)");
    expect(rule(".admin-stat__value")).toContain("font-variant-numeric: tabular-nums");
    expect(rule(".admin-stat__value")).not.toContain("overflow-wrap: anywhere");
    expect(component).not.toContain("<v-icon");
  });

  test("is reused by feature-owned summary projections", async () => {
    const sources = await Promise.all(
      [
        "../src/features/ai/pages/AiManagementPage.vue",
        "../src/features/dashboard/components/DashboardMetricGrid.vue",
        "../src/features/giving/components/GivingSummaryCards.vue"
      ].map(read)
    );

    for (const source of sources) {
      expect(source).toContain('import AdminStatGroup from "@/core/ui/AdminStatGroup.vue"');
      expect(source).toContain("<AdminStatGroup");
    }
  });
});
