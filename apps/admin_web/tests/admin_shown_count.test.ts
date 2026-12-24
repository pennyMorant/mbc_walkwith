import { describe, expect, test } from "bun:test";

import { renderComponent } from "./support/render_vue";

const { default: AdminShownCount } = await import("../src/core/ui/AdminShownCount.vue");
const { useI18n } = await import("../src/core/i18n/i18n");

// Admin lists load a page at a time and the API gives no totals, so a list
// counts only the rows it shows and never summarizes them as if they were
// all the records.
describe("shown rows count", () => {
  test("says how many rows are shown, and when more can load", async () => {
    useI18n().locale.value = "en";
    expect(await renderComponent(AdminShownCount, { props: { count: 50 } })).toContain(
      "50 shown"
    );
    const more = await renderComponent(AdminShownCount, {
      props: { count: 50, more: true }
    });
    expect(more).toContain("50 shown · more below");
    expect(await renderComponent(AdminShownCount, { props: { count: 0 } })).not.toContain(
      "shown"
    );
  });

  test("replaces counts and status breakdowns of loaded rows", async () => {
    const read = (path: string) =>
      Bun.file(new URL(`../src/features/${path}`, import.meta.url)).text();
    const lists = {
      "audit/components/AuditLogFiltersCard.vue": "shownCount",
      "bible-notes/components/BibleNoteFilterCard.vue": "shownCount",
      "jobs/components/JobQueueCard.vue": "jobs.length",
      "members/pages/MembersPage.vue": "members.length",
      "life-posts/components/LifePostLibraryCard.vue": "posts.length",
      "media/components/MediaCleanupCard.vue": "tasks.length",
      "newcomers/components/NewcomerFiltersCard.vue": "shownCount",
      "notifications/components/NotificationDeliveryFiltersCard.vue": "shownCount",
      "prayer/components/PrayerRequestsTable.vue": "requests.length",
      "sermons/components/SermonAudioCleanupCard.vue": "tasks.length",
      "sermons/components/SermonLibraryCard.vue": "sermons.length",
      "users/pages/UsersPage.vue": "users.length",
      "care/pages/CarePage.vue": "requests.length"
    };
    for (const [path, count] of Object.entries(lists)) {
      const source = await read(path);
      expect(source).toContain(`<AdminShownCount :count="${count}"`);
      expect(source).not.toMatch(/<v-chip[^>]*>\s*\{\{ [a-zA-Z]+\.length \}\}/);
    }

    const pages = await Promise.all(
      [
        "bible-notes/composables/use_bible_notes_page.ts",
        "care/pages/CarePage.vue",
        "life-posts/composables/use_life_posts_page_controller.ts",
        "newcomers/composables/use_newcomer_page.ts",
        "notifications/pages/NotificationsPage.vue",
        "prayer/composables/use_prayer_page.ts"
      ].map(read)
    );
    for (const source of pages) {
      // No status tallies over the loaded page.
      expect(source).not.toMatch(/\.filter\([^)]*=>[^)]*status[^)]*\)\s*\.length/);
      expect(source).not.toContain("statusSummary");
      expect(source).not.toContain("<AdminMetricGrid");
    }
  });
});
