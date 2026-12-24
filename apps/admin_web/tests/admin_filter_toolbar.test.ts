import { describe, expect, test } from "bun:test";

// Every list filter row is the shared AdminFilterBar (see
// admin_filter_bar.test.ts); these check the pages built around it.
describe("admin filter layout", () => {
  test("keeps giving on the shared filter bar instead of feature-local copies", async () => {
    const givingCards = await Promise.all(
      [
        "GivingFundsCard.vue",
        "GivingProviderEventsCard.vue",
        "GivingReconciliationCard.vue",
        "GivingStatementsCard.vue",
        "GivingTransactionsCard.vue"
      ].map((file) =>
        Bun.file(
          new URL(`../src/features/giving/components/${file}`, import.meta.url)
        ).text()
      )
    );
    const removedCopy = Bun.file(
      new URL(
        "../src/features/giving/components/GivingFilterActions.vue",
        import.meta.url
      )
    );

    for (const source of givingCards) {
      expect(source).toContain("AdminFilterBar");
      expect(source).not.toContain("AdminFilterActions");
      expect(source).not.toContain("GivingFilterActions");
    }
    expect(await removedCopy.exists()).toBe(false);
  });

  test("shares responsive result switching beside shared filters", async () => {
    const resultPanels = await Promise.all(
      [
        "groups/components/GroupAttendancePanel.vue",
        "groups/components/GroupMaterialsPanel.vue",
        "groups/components/GroupMembershipsPanel.vue",
        "sermon-discussion-guides/components/SermonDiscussionResponsesPanel.vue"
      ].map((path) =>
        Bun.file(new URL(`../src/features/${path}`, import.meta.url)).text()
      )
    );

    for (const source of resultPanels) {
      expect(source).toContain("AdminResponsiveTable");
      expect(source).not.toContain('class="d-none d-md-block"');
      expect(source).not.toContain('class="d-md-none"');
    }
  });
});
