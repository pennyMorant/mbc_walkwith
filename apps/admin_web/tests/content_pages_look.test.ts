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
      "dashboard/components/DashboardQuickActions.vue",
      "sermon-discussion-guides/components/SermonDiscussionGuideEditor.vue",
      "life-posts/components/LifePostLibraryCard.vue",
      "life-posts/components/LifePostDetailsFields.vue",
      "life-posts/components/LifeEventRegistrationSettings.vue",
      "life-posts/components/LifePostPublishChecklist.vue",
      "life-posts/components/LifePostNotificationPanel.vue",
      "bible-knowledge/components/BibleKnowledgeEntityEditor.vue",
      "media/components/MediaLibraryCard.vue",
      "media/components/MediaCleanupCard.vue"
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
      ],
      ["sermon-discussion-guides/components/SermonDiscussionGuideListCard.vue", "guideStatusTone("],
      [
        "sermon-discussion-guides/components/SermonDiscussionResponsesPanel.vue",
        "responseStatusTone("
      ],
      ["life-posts/components/LifePostLibraryCard.vue", "lifePostStatusTone("],
      ["life-posts/components/LifePostPreviewCard.vue", "lifePostStatusTone("],
      ["life-posts/components/LifePostPublishChecklist.vue", "lifePostReadinessTone("],
      ["life-posts/components/LifeEventRegistrationList.vue", "eventRegistrationStatusTone("],
      [
        "bible-knowledge/components/BibleKnowledgeEntityListCard.vue",
        "bibleKnowledgeStatusTone("
      ],
      ["bible-notes/components/BibleNoteResults.vue", "bibleNoteStatusTone("],
      ["bible-notes/components/BibleNoteModerationDrawer.vue", "bibleNoteStatusTone("],
      ["media/components/MediaCleanupCard.vue", "mediaCleanupStatusTone("],
      ["media/components/MediaAssetTable.vue", "mediaConsentTone("],
      ["reading-plans/components/ReadingPlanLibraryPanel.vue", "readingPlanStatusTone("],
      ["reading-plans/pages/ReadingPlansPage.vue", "readingPlanStatusTone("],
      [
        "reading-plans/components/ReadingPlanAssignmentsPanel.vue",
        "readingPlanAssignmentStatusTone("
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
    // Typed filters read "Speaker: Type…", so they do not pass for selects.
    expect(library.match(/<AdminFilterText/g)?.length).toBe(2);

    const cleanup = await read("sermons/components/SermonAudioCleanupCard.vue");
    expect(cleanup).toContain("<AdminFilterSelect");
    // The cleanup list opens on failed tasks; only another choice reads as set.
    expect(cleanup).toContain(":set=\"status !== 'failed'\"");
    expect(cleanup).toContain(":aria-label=\"t('common.refresh')\"");

    const life = await read("life-posts/components/LifePostLibraryCard.vue");
    expect(life).toContain('<LifePostLibraryFilters class="pa-4"');
    expect(life.indexOf("<LifePostLibraryFilters")).toBeLessThan(life.indexOf("<v-divider />"));
    expect(life).toContain("<AdminDataState");
    const lifeFilters = await read("life-posts/components/LifePostLibraryFilters.vue");
    expect(lifeFilters.match(/<AdminFilterSelect/g)?.length).toBe(2);
    expect(lifeFilters).toContain(':placeholder="t(\'Search\')"');

    const knowledge = await read("bible-knowledge/components/BibleKnowledgeEntityListCard.vue");
    expect(knowledge.match(/<AdminFilterSelect/g)?.length).toBe(4);
    expect(knowledge).not.toContain("<v-select");
    // Translation and locale always hold a value; only a change reads as set.
    expect(knowledge).toContain(`:set="filters.translationId !== 'web'"`);
    expect(knowledge).toContain(`:set="filters.locale !== 'en'"`);

    const notes = await read("bible-notes/components/BibleNoteFilterCard.vue");
    expect(notes.match(/<AdminFilterSelect/g)?.length).toBe(2);
    expect(notes).toContain('<AdminFilterText');
    expect(notes).toContain(':label="t(\'Verse ID\')"');

    // Upload is the media page's one primary action, in the page header.
    const media = await read("media/pages/MediaPage.vue");
    expect(media).toMatch(/<AdminPageHeader[\s\S]*?<MediaUploadButton[\s\S]*?<\/AdminPageHeader>/);
    const mediaCleanup = await read("media/components/MediaCleanupCard.vue");
    expect(mediaCleanup).toContain(":set=\"status !== 'failed'\"");
    expect(mediaCleanup).toContain(":title=\"t('common.refresh')\"");
  });

  test("the guide list is one card: its filter bar, a hairline, then the rows", async () => {
    const page = await read("sermon-discussion-guides/pages/SermonDiscussionGuidesPage.vue");
    const list = page.slice(page.indexOf('<v-card class="guides-layout__list">'));
    expect(list.indexOf("<SermonDiscussionGuideFiltersCard")).toBeLessThan(list.indexOf("<v-divider />"));
    expect(list.indexOf("<v-divider />")).toBeLessThan(list.indexOf("<SermonDiscussionGuideListCard"));
    // Inside the editor card the translations are an inset group, not a card.
    expect(page).toMatch(/<ContentLocalizationCard[\s\S]*?\binset\b/);
    // Responses show on their own panel only.
    expect(page).toContain(`v-else-if="activePanel === 'responses'"`);
    const filters = await read("sermon-discussion-guides/components/SermonDiscussionGuideFiltersCard.vue");
    expect(filters).not.toContain("<v-card");
    expect(filters.match(/<AdminFilterSelect/g)?.length).toBe(2);
    expect(filters).toContain("<AdminMemberPicker");
  });

  test("the reading plan list is one card: its filter bar, a hairline, then the rows", async () => {
    const page = await read("reading-plans/pages/ReadingPlansPage.vue");
    const list = page.slice(page.indexOf('<v-card class="plans-layout__list">'));
    expect(list.indexOf("<ReadingPlanFiltersCard")).toBeLessThan(list.indexOf("<v-divider />"));
    expect(list.indexOf("<v-divider />")).toBeLessThan(list.indexOf("<ReadingPlanLibraryPanel"));
    const filters = await read("reading-plans/components/ReadingPlanFiltersCard.vue");
    expect(filters).not.toContain("<v-card");
    expect(filters.match(/<AdminFilterSelect/g)?.length).toBe(3);
    const library = await read("reading-plans/components/ReadingPlanLibraryPanel.vue");
    expect(library).not.toContain("<v-card");
  });

  test("a create drawer keeps Cancel and its primary action in the sticky footer", async () => {
    const drawer = await read("sermons/components/SermonCreateDrawer.vue");
    const footer = drawer.slice(drawer.indexOf('class="admin-drawer-footer'));
    expect(footer).toContain('t("common.cancel")');
    expect(footer).toContain('t("sermonPage.create.submit")');
  });
});
