import { renderComponent } from "./support/render_vue";

import { describe, expect, test } from "bun:test";
import { computed, effectScope, h, nextTick, reactive, ref, watch } from "vue";

import { useAdminFilters } from "../src/core/ui/use_admin_filters";

const AdminFilterBar = (await import("../src/core/ui/AdminFilterBar.vue")).default;

type Form = { query: string; status: string; year: string };
const defaults = (): Form => ({ query: "", status: "", year: "2026" });
const snapshot = (form: Form) => ({
  query: form.query.trim(),
  status: form.status,
  year: Number(form.year)
});

function filters(delayMs = 30) {
  const form = reactive(defaults());
  const scope = effectScope();
  const state = scope.run(() =>
    useAdminFilters({ form, defaults, snapshot, searchKeys: ["query"], delayMs })
  )!;
  return { form, scope, state };
}

describe("admin filter state", () => {
  test("a select applies as soon as it is chosen", async () => {
    const { form, scope, state } = filters();

    form.status = "pending";
    await nextTick();

    expect(state.applied.value).toEqual({ query: "", status: "pending", year: 2026 });
    scope.stop();
  });

  test("search applies once typing pauses, not on every key", async () => {
    const { form, scope, state } = filters(30);
    const applied: string[] = [];
    scope.run(() => watch(state.applied, (value) => applied.push(value.query)));

    form.query = "g";
    await nextTick();
    form.query = "gr";
    await nextTick();
    form.query = "grace ";
    await nextTick();
    expect(state.applied.value.query).toBe("");

    await Bun.sleep(60);
    expect(state.applied.value.query).toBe("grace");
    expect(applied).toEqual(["grace"]);
    scope.stop();
  });

  test("another typed filter waits like search but counts as a set filter", async () => {
    const form = reactive({ query: "", speaker: "" });
    const scope = effectScope();
    const state = scope.run(() =>
      useAdminFilters({
        form,
        defaults: () => ({ query: "", speaker: "" }),
        snapshot: (value: typeof form) => ({ ...value }),
        searchKeys: ["query"],
        textKeys: ["speaker"],
        delayMs: 20
      })
    )!;

    form.speaker = "Chen";
    await nextTick();
    expect(state.applied.value.speaker).toBe("");
    expect(state.activeCount.value).toBe(1);
    expect(state.searchActive.value).toBe(false);
    await Bun.sleep(40);
    expect(state.applied.value.speaker).toBe("Chen");
    scope.stop();
  });

  test("choosing a select while typing applies the search with it", async () => {
    const { form, scope, state } = filters(1000);

    form.query = "grace";
    await nextTick();
    form.status = "approved";
    await nextTick();

    expect(state.applied.value).toEqual({ query: "grace", status: "approved", year: 2026 });
    scope.stop();
  });

  test("an unchanged snapshot does not replace the applied one", async () => {
    const { form, scope, state } = filters(10);
    const first = state.applied.value;

    form.query = "  ";
    await nextTick();
    await Bun.sleep(30);

    expect(state.applied.value).toBe(first);
    scope.stop();
  });

  test("counts filters set away from their default and clears them at once", async () => {
    const { form, scope, state } = filters(1000);
    expect(state.hasActiveFilters.value).toBe(false);

    form.year = "2025";
    form.status = "hidden";
    form.query = "grace";
    await nextTick();
    expect(state.activeCount.value).toBe(2);
    expect(state.searchActive.value).toBe(true);
    expect(state.hasActiveFilters.value).toBe(true);

    state.clear();
    await nextTick();
    expect(form).toEqual(defaults());
    expect(state.applied.value).toEqual({ query: "", status: "", year: 2026 });
    expect(state.hasActiveFilters.value).toBe(false);
    scope.stop();
  });

  test("reads a field a picker emptied to null as its default", async () => {
    const { form, scope, state } = filters();

    (form as { status: string | null }).status = null;
    (form as { query: string | null }).query = null;
    await nextTick();

    expect(state.applied.value).toEqual({ query: "", status: "", year: 2026 });
    expect(state.hasActiveFilters.value).toBe(false);
    scope.stop();
  });

  test("stopping the page cancels a pending search", async () => {
    const { form, scope, state } = filters(20);

    form.query = "grace";
    await nextTick();
    scope.stop();
    await Bun.sleep(40);

    expect(state.applied.value.query).toBe("");
  });
});

function barState(activeCount: number, searchActive = false) {
  return {
    activeCount: ref(activeCount),
    hasActiveFilters: computed(() => activeCount > 0 || searchActive),
    clear: () => undefined
  };
}

describe("admin filter bar", () => {
  const slots = {
    search: () => h("input", { class: "test-search" }),
    default: () => h("select", { class: "test-select" })
  };

  test("shows Clear filters only while a filter or search is set", async () => {
    const idle = await renderComponent(AdminFilterBar, { props: { state: barState(0) }, slots });
    const filtered = await renderComponent(AdminFilterBar, { props: { state: barState(1) }, slots });
    const searched = await renderComponent(AdminFilterBar, {
      props: { state: barState(0, true) },
      slots
    });

    expect(idle).not.toContain("Clear filters");
    expect(filtered).toContain("Clear filters");
    expect(searched).toContain("Clear filters");
  });

  test("has no Apply or Go button", async () => {
    const html = await renderComponent(AdminFilterBar, { props: { state: barState(2) }, slots });

    expect(html).not.toMatch(/Apply|>Go</);
    expect(html).not.toContain('type="submit"');
  });

  test("lays every filter out in one row on wide screens", async () => {
    const html = await renderComponent(AdminFilterBar, { props: { state: barState(2) }, slots, width: 1280 });

    expect(html).not.toContain("admin-filter-bar--folded");
    expect(html).not.toContain(">Filters");
    expect(html).toContain("test-search");
    expect(html).not.toContain('style="display:none;"');
  });

  test("on a phone folds the filters behind one button that shows how many are set", async () => {
    const html = await renderComponent(AdminFilterBar, { props: { state: barState(2) }, slots, width: 390 });

    expect(html).toContain("admin-filter-bar--folded");
    expect(html).toMatch(/Filters\s*<span class="admin-filter-bar__count[^"]*">\s*2\s*</);
    expect(html).toContain('aria-expanded="false"');
    expect(html).toMatch(/class="admin-filter-bar__controls" style="display:none;"/);
    // The search field stays visible beside the button.
    expect(html.indexOf("test-search")).toBeLessThan(html.indexOf("admin-filter-bar__toggle"));
  });

  test("on a phone a bar with only a search has no Filters button", async () => {
    const html = await renderComponent(AdminFilterBar, {
      props: { state: barState(0) },
      slots: { search: slots.search },
      width: 390
    });

    expect(html).not.toContain("admin-filter-bar__toggle");
  });
});

const listFilterRows = [
  "audit/components/AuditLogFiltersCard.vue",
  "bible-knowledge/components/BibleKnowledgeEntityListCard.vue",
  "bible-notes/components/BibleNoteFilterCard.vue",
  "care/pages/CarePage.vue",
  "courses/components/CourseCatalogCard.vue",
  "courses/components/CourseEnrollmentsPanel.vue",
  "discipleship/components/DiscipleshipAssignmentsPanel.vue",
  "discipleship/components/DiscipleshipFiltersCard.vue",
  "giving/components/GivingFundsCard.vue",
  "giving/components/GivingProviderEventsCard.vue",
  "giving/components/GivingReconciliationCard.vue",
  "giving/components/GivingStatementsCard.vue",
  "giving/components/GivingTransactionsCard.vue",
  "groups/components/GroupApplicationsPanel.vue",
  "groups/components/GroupAttendancePanel.vue",
  "groups/components/GroupCatalogCard.vue",
  "groups/components/GroupMaterialsPanel.vue",
  "groups/components/GroupMembershipsPanel.vue",
  "jobs/components/JobQueueCard.vue",
  "life-posts/components/LifeEventRegistrationsCard.vue",
  "life-posts/components/LifePostLibraryFilters.vue",
  "media/components/MediaLibraryCard.vue",
  "members/pages/MembersPage.vue",
  "newcomers/components/NewcomerFiltersCard.vue",
  "notifications/components/NotificationDeliveryFiltersCard.vue",
  "prayer/components/PrayerRequestsTable.vue",
  "reading-plans/components/ReadingPlanAssignmentsPanel.vue",
  "reading-plans/components/ReadingPlanFiltersCard.vue",
  "sermon-discussion-guides/components/SermonDiscussionGuideFiltersCard.vue",
  "sermon-discussion-guides/components/SermonDiscussionResponsesPanel.vue",
  "serving/components/ServingAssignmentsCard.vue",
  "serving/components/ServingAvailabilityPanel.vue",
  "serving/components/ServingCheckInsPanel.vue",
  "sermons/components/SermonLibraryCard.vue",
  "settings/components/SettingsFiltersCard.vue"
];

describe("list pages", () => {
  test("every list filter row is the shared filter bar, with no Apply or Go", async () => {
    const sources = await Promise.all(
      listFilterRows.map(async (path) => ({
        path,
        source: await Bun.file(
          new URL(`../src/features/${path}`, import.meta.url)
        ).text()
      }))
    );
    const catalog = await Bun.file(
      new URL("../src/core/ui/AdminCatalogFilters.vue", import.meta.url)
    ).text();

    for (const { path, source } of [
      ...sources,
      { path: "AdminCatalogFilters.vue", source: catalog }
    ]) {
      const problems = [
        source.includes("<AdminFilterBar") ? "" : "no AdminFilterBar",
        source.includes(':state="') ? "" : "no filter state",
        source.includes("AdminFilterToolbar") ? "old toolbar" : "",
        source.includes("common.go") ? "Go button" : "",
        /@apply(-filters)?="/.test(source) ? "apply intent" : "",
        source.includes("@keyup.enter") ? "enter to apply" : ""
      ].filter(Boolean);
      expect({ path, problems }).toEqual({ path, problems: [] });
    }
  });
});

describe("filter bar copy", () => {
  test("every admin locale has the same filter bar words", async () => {
    const { filterMessages } = await import("../src/core/i18n/filter_messages");
    const english = Object.keys(filterMessages.en).sort();
    expect(english).toEqual([
      "filters.allGroups",
      "filters.allMembers",
      "filters.clear",
      "filters.currentMember",
      "filters.currentNewcomer",
      "filters.memberNeedsAccess",
      "filters.newcomerNeedsAccess",
      "filters.noMatches",
      "filters.personSearch",
      "filters.prefix",
      "filters.shown",
      "filters.shownMore",
      "filters.toggle"
    ]);
    for (const locale of ["es", "zh-Hans", "zh-Hant"] as const) {
      expect(Object.keys(filterMessages[locale]).sort()).toEqual(english);
      for (const key of english) {
        expect(filterMessages[locale][key]?.trim()).toBeTruthy();
        // "{label}:" is punctuation only; Spanish shares the English colon.
        if (key === "filters.prefix") continue;
        expect(filterMessages[locale][key]).not.toBe(filterMessages.en[key]);
      }
    }
  });
});
