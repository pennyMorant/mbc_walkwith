import { describe, expect, test } from "bun:test";

const paths = {
  controller: "../src/features/prayer/composables/use_prayer_page.ts",
  drawer: "../src/features/prayer/components/PrayerModerationDrawer.vue",
  listQuery: "../src/features/prayer/composables/use_prayer_list_query.ts",
  page: "../src/features/prayer/pages/PrayerPage.vue",
  table: "../src/features/prayer/components/PrayerRequestsTable.vue"
};

describe("prayer query and command state", () => {
  test("applies filters through the shared filter bar", async () => {
    const [query, page, table] = await Promise.all([
      Bun.file(new URL(paths.listQuery, import.meta.url)).text(),
      Bun.file(new URL(paths.page, import.meta.url)).text(),
      Bun.file(new URL(paths.table, import.meta.url)).text()
    ]);

    expect(query).toContain('["prayer-requests", appliedFilters.value] as const');
    expect(query).toContain("useAdminFilters({");
    expect(query).toContain("snapshot: prayerListFilterSnapshot");
    expect(query).toContain('searchKeys: ["query"]');
    expect(query).toContain("exact: true");
    expect(page).toContain(':filter-state="filterState"');
    expect(page).toContain('@retry="refreshList"');
    expect(table).not.toContain("@/core/api");
    expect(table).toContain("<AdminFilterBar");
    expect(table).not.toContain("AdminFilterToolbar");
    expect(table).not.toContain("Group ID");
  });

  test("preserves canonical results when a refresh fails", async () => {
    const [query, page, table] = await Promise.all([
      Bun.file(new URL(paths.listQuery, import.meta.url)).text(),
      Bun.file(new URL(paths.page, import.meta.url)).text(),
      Bun.file(new URL(paths.table, import.meta.url)).text()
    ]);

    expect(query).toContain("data.value === undefined");
    expect(query).toContain("data.value !== undefined");
    expect(page).toContain(':error-message="listErrorMessage"');
    expect(page).toContain(':refresh-error-message="listRefreshErrorMessage"');
    expect(table).toContain("AdminDataState");
    expect(table).toContain("AdminRefreshAlert");
  });

  test("keeps responsive list presentation transport-free", async () => {
    const table = await Bun.file(new URL(paths.table, import.meta.url)).text();

    expect(table).toContain("AdminResponsiveTable");
    expect(table).toContain('<template #desktop>');
    expect(table).toContain('<template #mobile>');
    expect(table).not.toContain("d-none d-md-block");
    expect(table).not.toContain("d-md-none");
    expect(table.match(/v-for="request in requests"/g)).toHaveLength(2);
    expect(table).toContain("emit('open', request)");
    expect(table).not.toContain("auth_store");
  });

  test("guards moderation results and errors by active drawer context", async () => {
    const [controller, drawer, page] = await Promise.all([
      Bun.file(new URL(paths.controller, import.meta.url)).text(),
      Bun.file(new URL(paths.drawer, import.meta.url)).text(),
      Bun.file(new URL(paths.page, import.meta.url)).text()
    ]);

    expect(controller).toContain("prayerCommandTargetsSelection");
    expect(controller).toContain("commandPending");
    expect(controller).not.toContain("openRequest(request);");
    expect(controller).toContain("captureMutationError(error, intent.requestId)");
    expect(page).toContain(':error-message="mutationErrorMessage"');
    expect(page).toContain(':command-pending="commandPending"');
    expect(drawer).toContain(":disabled=\"!canModerate || commandPending\"");
    // Save and Approve stay pressable; a group share without its group is
    // marked under the group field.
    expect(controller).toContain("!moderationCheck.check()");
    expect(drawer).toContain(':error-messages="errors.groupId"');
    expect(drawer).not.toContain("canUpdate");
  });
});
