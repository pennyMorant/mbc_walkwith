import { FailedAnswer, usePageHarness } from "./support/page_harness";

import { beforeEach, describe, expect, test } from "bun:test";
import { effectScope } from "vue";

import { useAdminToast } from "../src/core/ui/use_admin_toast";
import { useCommandFailure } from "../src/core/ui/use_command_failure";
import { useDiscipleshipPageController } from "../src/features/discipleship/composables/use_discipleship_page_controller";
import { useReadingPlansPage } from "../src/features/reading-plans/composables/use_reading_plans_page";
import { useSermonDiscussionGuidesPage } from "../src/features/sermon-discussion-guides/composables/use_sermon_discussion_guides_page";

const api = usePageHarness();
const toast = useAdminToast();
const times = { createdAt: "2031-03-01T10:00:00.000Z", updatedAt: "2031-03-01T10:00:00.000Z" };

beforeEach(() => toast.dismiss());

test("a command that fails after its page was left is told in a toast", () => {
  const shown: string[] = [];
  const scope = effectScope();
  const report = scope.run(() => useCommandFailure((key) => key))!;
  report("Too long.", true, (message) => shown.push(message));
  expect(shown).toEqual(["Too long."]);
  expect(toast.state.value.open).toBe(false);
  scope.stop();
  report("Too long.", true, (message) => shown.push(message));
  expect(shown).toHaveLength(1);
  expect(toast.state.value).toMatchObject({ open: true, tone: "error" });
});

type PanelPage = { selected: () => string | undefined; title: () => string; newForm: () => void; type: (title: string) => void; save: () => void };
const panels: Record<string, { route: string; answer: object; start: () => PanelPage }> = {
  "reading plan": {
    route: "POST /reading-plans",
    answer: { id: "a", ...times },
    start: () => {
      const page = api.runController(useReadingPlansPage);
      return {
        selected: () => page.selectedPlan.value?.id,
        title: () => page.planForm.title,
        newForm: page.newPlan,
        type: (title) => Object.assign(page.planForm, { title }),
        save: page.savePlan
      };
    }
  },
  "discussion guide": {
    route: "POST /sermon-discussion-guides",
    answer: { id: "a", revision: 1, generatedMetadata: {}, ...times },
    start: () => {
      const page = api.runController(useSermonDiscussionGuidesPage);
      return {
        selected: () => page.selectedGuide.value?.id,
        title: () => page.guideForm.title,
        newForm: page.newGuide,
        type: (title) => Object.assign(page.guideForm, { title, sermonId: title && "s" }),
        save: page.saveGuide
      };
    }
  },
  "discipleship journey": {
    route: "POST /discipleship/journeys",
    answer: { id: "a", stageCount: 0, taskCount: 0, assignedCount: 0, ...times },
    start: () => {
      const page = api.runController(useDiscipleshipPageController);
      return {
        selected: () => page.selectedJourney.value?.id,
        title: () => page.journeyForm.title,
        newForm: page.newJourney,
        type: (title) => Object.assign(page.journeyForm, { title }),
        save: page.saveJourney
      };
    }
  }
};

describe.each(Object.keys(panels))("a new %s", (name) => {
  const { route, answer, start } = panels[name]!;

  async function savingFirst(fails: boolean) {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    api.on(route, async ({ body }) => {
      await held;
      if (fails) throw new FailedAnswer(503, "unavailable");
      return { ...(body as object), ...answer };
    });
    const page = start();
    page.newForm();
    page.type("First");
    page.save();
    await api.settle();
    expect(api.sent.some(({ method, path }) => `${method} ${path}` === route)).toBe(true);
    return { page, answer: async () => (release(), await api.settle(40)) };
  }

  test("opens as the saved one", async () => {
    const { page, answer: arrive } = await savingFirst(false);
    await arrive();
    expect(page.selected()).toBe("a");
  });

  test("does not replace the next new form", async () => {
    const { page, answer: arrive } = await savingFirst(false);
    page.type("");
    page.newForm();
    page.type("Second");
    await arrive();
    expect(page.selected()).toBeUndefined();
    expect(page.title()).toBe("Second");
  });

  test("that fails after the next was begun is told in a toast", async () => {
    const { page, answer: arrive } = await savingFirst(true);
    page.type("");
    page.newForm();
    await arrive();
    expect(toast.state.value).toMatchObject({ open: true, tone: "error" });
  });
});

/** Every form whose save the admin can still see run. */
test.each([
  ["bible-knowledge/components/BibleKnowledgeEntityEditor.vue", 'v-form class="knowledge-editor mt-5" :disabled="saving || deleting"'],
  ["bible-notes/components/BibleNoteModerationDrawer.vue", ':disabled="hiding || restoring"'],
  ["courses/components/CourseLessonsPanel.vue", ':disabled="lessonPending"'],
  ["giving/components/GivingStatementGeneratorCard.vue", 'v-form class="giving-statement-form" :disabled="isGenerating"'],
  ["life-posts/pages/LifePostsPage.vue", ':disabled="lifePostCommandPending"'],
  ["sermons/components/SermonCreateDrawer.vue", 'v-form class="mt-6" :disabled="loading"'],
  ["sermons/pages/SermonsPage.vue", ':disabled="sermonRecordCommandPending"'],
  ["serving/components/ServingAssignmentsCard.vue", ':disabled="createPending"'],
  ["serving/components/ServingAvailabilityPanel.vue", ':disabled="createPending"'],
  ["serving/components/ServingCheckInsPanel.vue", ':disabled="savePending"'],
  ["serving/components/ServingSetupCard.vue", ':disabled="createTeamPending"'],
  ["settings/components/SettingsEditorDrawer.vue", ':inert="savePending"'],
  ["content-localization/components/ContentLocalizationCard.vue", ':disabled="isSaving || isGenerating"'],
  ["ai/pages/AiManagementPage.vue", 'canManage && !providerSavePending']
])("%s disables its fields while it saves", async (path, disabled) => {
  const source = await Bun.file(new URL(`../src/features/${path}`, import.meta.url)).text();
  expect(source).toContain(disabled);
});
