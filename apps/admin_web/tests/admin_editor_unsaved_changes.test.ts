import { usePageHarness } from "./support/page_harness";

import { aiCapabilitySchema } from "@mbc/api-contracts";
import { describe, expect, test } from "bun:test";

import { useAiManagementController } from "../src/features/ai/composables/use_ai_management_controller";
import { useBibleKnowledgePage } from "../src/features/bible-knowledge/composables/use_bible_knowledge_page";
import { useCoursePageController } from "../src/features/courses/composables/use_course_page_controller";
import { useDiscipleshipPageController } from "../src/features/discipleship/composables/use_discipleship_page_controller";
import { useGivingPageController } from "../src/features/giving/composables/use_giving_page_controller";
import { useGroupMinistryPage } from "../src/features/groups/composables/use_group_ministry_page";
import { useLifePostsPageController } from "../src/features/life-posts/composables/use_life_posts_page_controller";
import { usePrayerPage } from "../src/features/prayer/composables/use_prayer_page";
import { useReadingPlansPage } from "../src/features/reading-plans/composables/use_reading_plans_page";
import { useSermonDiscussionGuidesPage } from "../src/features/sermon-discussion-guides/composables/use_sermon_discussion_guides_page";
import { useSermonsPageController } from "../src/features/sermons/composables/use_sermons_page_controller";

const api = usePageHarness();

type Drawer = { value: boolean };
type Guard = {
  confirmDiscard: () => void;
  confirmOpen: { value: boolean };
  isDirty: { value: boolean };
};

/** Untouched, the editor closes at once; edited, it stays until Discard. */
function expectGuardedDrawer(drawer: Drawer, guard: Guard, open: () => void, edit: () => void) {
  open();
  expect(drawer.value).toBe(true);
  drawer.value = false;
  expect(drawer.value).toBe(false);
  expect(guard.confirmOpen.value).toBe(false);

  open();
  edit();
  drawer.value = false;
  expect(drawer.value).toBe(true);
  expect(guard.confirmOpen.value).toBe(true);
  guard.confirmDiscard();
  expect(drawer.value).toBe(false);

  // What was discarded does not come back as an unsaved edit.
  open();
  expect(guard.isDirty.value).toBe(false);
}

/** Choosing another record asks while edits are unsaved. */
function expectGuardedSwitch(guard: Guard, edit: () => void, choose: () => void, current: () => unknown) {
  const before = current();
  edit();
  choose();
  expect(current()).toBe(before);
  expect(guard.confirmOpen.value).toBe(true);
  guard.confirmOpen.value = false;
  expect(current()).toBe(before);
  choose();
  guard.confirmDiscard();
  expect(current()).not.toBe(before);
  expect(guard.isDirty.value).toBe(false);
}

const sermon = {
  id: "sermon-1", revision: 1, title: "Grace", sourceLocale: "en", speaker: "Pastor",
  sermonDate: "2026-05-03", series: null, topics: [], primaryReference: null, summary: null,
  transcript: null, reviewMarkdown: null, outline: [], references: [], status: "draft",
  audio: { status: "missing" }
};
const post = {
  id: "post-1", revision: 1, sourceLocale: "en", type: "sunday", title: "Picnic", body: "",
  meta: "", iconName: "church", startsAt: null, endsAt: null, visibility: "public",
  imageMediaId: null, imageUrl: null, sort: 0, ctaLabel: null, ctaUrl: null,
  registrationEnabled: false, registrationCapacity: null, registrationDeadline: null,
  registrationAllowCancellation: true, registrationMaxPartySize: 1, status: "draft"
};
const course = (id: string) => ({
  id, title: id, description: "", teacherName: "", location: "", scheduleText: "",
  visibility: "members", status: "draft", capacity: null, lessonCount: 0
});
const group = (id: string) => ({
  id, name: id, description: "", meetingTime: "", location: "", leaderName: "",
  visibility: "members", status: "active", capacity: null
});

describe("drawer editors ask before unsaved edits are lost", () => {
  test("sermon", () => {
    const page = api.runController(useSermonsPageController);
    expectGuardedDrawer(page.detailDrawer, page.editor, () => page.openSermon(sermon as never), () => {
      page.editForm.outline.push({ title: "Point one", startSeconds: 0, summary: "" });
    });
    page.editForm.title = "Grace and peace";
    page.openCreateSermon();
    expect(page.createDrawer.value).toBe(false);
    page.editor.confirmDiscard();
    expect(page.createDrawer.value).toBe(true);
    expect(page.detailDrawer.value).toBe(false);
  });

  test("life post", () => {
    const page = api.runController(useLifePostsPageController);
    expectGuardedDrawer(page.drawer, page.editor, () => page.openPost(post as never), () => {
      page.form.notificationTranslations.en.title = "Come along";
    });
    page.drawer.value = false;
    expectGuardedDrawer(page.drawer, page.editor, page.newPost, () => (page.form.title = "New"));
  });

  test("prayer, Bible entry and giving fund", () => {
    const prayer = api.runController(usePrayerPage);
    expectGuardedDrawer(prayer.drawer, prayer.editor,
      () => prayer.openRequest({ id: "p1", visibility: "private", groupId: null, moderationNote: "" } as never),
      () => (prayer.form.moderationNote = "Called"));

    const bible = api.runController(useBibleKnowledgePage);
    expectGuardedDrawer(bible.drawer, bible.editor,
      () => bible.openEntity({ id: "paul", type: "person", name: "Paul", category: "", summary: "", description: "", sections: [], aliases: [], verseAliases: {}, status: "draft" } as never),
      () => bible.addSection());

    const giving = api.runController(useGivingPageController);
    expectGuardedDrawer(giving.fundDrawer, giving.fundEditor,
      () => giving.openFund({ id: "f1", code: "general", name: "General", description: "", status: "active", targetAmountCents: null, sort: 0 } as never),
      () => (giving.fundForm.name = "General fund"));
  });

  test("course and group, and the forms beside them", () => {
    const courses = api.runController(useCoursePageController);
    courses.selectCourse(course("a") as never);
    expectGuardedDrawer(courses.drawer, courses.editor, courses.editCourse, () => (courses.form.title = "Alpha"));
    // Edit starts from the course, not from what was discarded.
    expect(courses.form.title).toBe("a");
    expectGuardedSwitch(courses.lessonEditor, () => (courses.lessonForm.title = "Week 1"),
      () => courses.selectCourse(course("b") as never), () => courses.selectedCourse.value?.id);

    const groups = api.runController(useGroupMinistryPage);
    groups.selectGroup(group("a") as never);
    expectGuardedDrawer(groups.drawer, groups.editor, () => groups.editGroup(group("a") as never), () => (groups.form.name = "Alpha"));
    expectGuardedSwitch(groups.activityEditor, () => (groups.attendanceForm.note = "Late"),
      () => groups.selectGroup(group("b") as never), () => groups.selectedGroup.value?.id);
  });
});

describe("editors on the page ask before another record replaces them", () => {
  test("reading plan", () => {
    const page = api.runController(useReadingPlansPage);
    const plan = (id: string) => ({ id, title: id, description: "", status: "draft", visibility: "public", locale: "en", durationDays: 7 });
    page.selectPlan(plan("a") as never);
    expectGuardedSwitch(page.editor, () => (page.dayForm.title = "Day one"),
      () => page.selectPlan(plan("b") as never), () => page.selectedPlan.value?.id);
    expectGuardedSwitch(page.editor, () => (page.planForm.title = "Edited"),
      page.newPlan, () => page.selectedPlan.value?.id);
  });

  test("discussion guide", () => {
    const page = api.runController(useSermonDiscussionGuidesPage);
    const guide = (id: string) => ({ id, revision: 1, sermonId: "s", sourceLocale: "en", title: id, summary: "", status: "draft", audienceType: "public", audienceId: null, questions: [], actionSteps: [], prayerPrompts: [], generatedMetadata: {} });
    page.selectGuide(guide("a") as never);
    expectGuardedSwitch(page.editor, page.addQuestion,
      () => page.selectGuide(guide("b") as never), () => page.selectedGuide.value?.id);
  });

  test("discipleship journey", () => {
    const page = api.runController(useDiscipleshipPageController);
    const journey = (id: string) => ({ id, title: id, description: "", status: "active" });
    page.selectJourney(journey("a") as never);
    expectGuardedSwitch(page.editor, () => (page.taskForm.title = "Read Mark 1"),
      () => page.selectJourney(journey("b") as never), () => page.selectedJourney.value?.id);
  });

  test("AI provider, with policies saved one at a time", async () => {
    const provider = (id: string) => ({ id, label: id, type: "openai", enabled: true, baseUrl: null, apiKeyConfigured: true, apiKeySuffix: null, defaultModel: "m", updatedAt: "2026-05-01T00:00:00.000Z" });
    const policy = (capability: string) => ({ capability, providerId: "a", model: "m", fallbackProviderId: null, fallbackModel: null, maxOutputTokens: 1000, timeoutMs: 1000 });
    const overview = {
      providers: [provider("a"), provider("b")],
      policies: [policy(aiCapabilitySchema.options[0]!), policy(aiCapabilitySchema.options[1]!)],
      budget: { monthlyTokenLimit: null, dailyTokenLimit: null },
      usage: [], todayTokens: 0, monthTokens: 0
    };
    api.on("GET /ai/management", () => overview);
    for (const { capability } of overview.policies) {
      api.on(`PUT /ai/policies/${capability}`, ({ body }) => ({ capability, ...(body as object) }));
    }
    const page = api.runController(useAiManagementController);
    await api.settle();
    expect(page.selectedProviderId.value).toBe("a");
    expect(page.editor.isDirty.value).toBe(false);
    expectGuardedSwitch(page.editor, () => (page.providerForm.label = "Edited"),
      () => page.selectProvider("b"), () => page.selectedProviderId.value);

    page.policyForms.value[0]!.model = "n";
    page.policyForms.value[1]!.model = "n";
    page.savePolicy(page.policyForms.value[0]!);
    await api.settle();
    expect(page.editor.isFormDirty("policies")).toBe(true);
    page.savePolicy(page.policyForms.value[1]!);
    await api.settle();
    expect(page.editor.isFormDirty("policies")).toBe(false);
  });
});
