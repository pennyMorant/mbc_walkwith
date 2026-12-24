import { describe, expect, test } from "bun:test";

// The content pages (sermons, guides, life posts, Bible knowledge and notes,
// media, reading plans and the dashboard) compose the shared admin pieces of
// docs/web_design_system.md §4 instead of styling their own.
const read = (path: string) =>
  Bun.file(new URL(`../src/features/${path}`, import.meta.url)).text();

const badgeImport = 'import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue"';

describe("content pages look", () => {
  test("titled parts of a page are sections, not cards", async () => {
    for (const path of [
      "sermons/components/SermonLibraryCard.vue",
      "sermons/components/SermonAudioCleanupCard.vue",
      "sermons/components/SermonPipelineTab.vue",
      "sermons/components/SermonReviewTab.vue",
      "sermons/components/SermonCreateDrawer.vue",
      "dashboard/components/DashboardMetricGrid.vue",
      "dashboard/components/DashboardRecentContent.vue",
      "dashboard/components/DashboardSystemHealth.vue",
      "dashboard/components/DashboardQuickActions.vue"
    ]) {
      const source = await read(path);
      expect({ path, section: source.includes("<AdminSection") }).toEqual({
        path,
        section: true
      });
    }
  });

  test("record statuses are badges whose tone comes from a presenter", async () => {
    for (const [path, tone] of [
      ["sermons/components/SermonLibraryCard.vue", "sermonStatusTone("],
      ["sermons/components/SermonAudioCleanupResults.vue", "sermonCleanupStatusTone("],
      ["sermons/components/SermonPipelineTab.vue", "sermonPipelineStepTone("],
      ["sermons/pages/SermonsPage.vue", "sermonStatusTone("],
      ["dashboard/components/DashboardRecentContent.vue", "dashboardRecentStatusTone("],
      [
        "content-localization/components/ContentLocalizationCard.vue",
        "contentTranslationTone("
      ]
    ] as const) {
      const source = await read(path);
      expect({ path, badge: source.includes(badgeImport) }).toEqual({ path, badge: true });
      expect({ path, tone: source.includes(tone) }).toEqual({ path, tone: true });
      expect({ path, chipColor: /<v-chip[^>]*:color=/.test(source) }).toEqual({
        path,
        chipColor: false
      });
    }
  });

  test("list filters read as compact filter selects and a quiet search", async () => {
    const library = await read("sermons/components/SermonLibraryCard.vue");
    expect(library).toContain("<AdminFilterSelect");
    expect(library).toContain(':placeholder="t(\'sermonField.search\')"');
    expect(library).toContain('<AdminFilterBar class="pa-4"');
    expect(library).not.toContain('<v-select');

    const cleanup = await read("sermons/components/SermonAudioCleanupCard.vue");
    expect(cleanup).toContain("<AdminFilterSelect");
    // The cleanup list opens on failed tasks; only another choice reads as set.
    expect(cleanup).toContain(":set=\"status !== 'failed'\"");
    expect(cleanup).toContain(":aria-label=\"t('common.refresh')\"");
  });

  test("a create drawer keeps Cancel and its primary action in the sticky footer", async () => {
    const drawer = await read("sermons/components/SermonCreateDrawer.vue");
    const footer = drawer.slice(drawer.indexOf('class="admin-drawer-footer'));
    expect(footer).toContain('t("common.cancel")');
    expect(footer).toContain('t("sermonPage.create.submit")');
  });
});
