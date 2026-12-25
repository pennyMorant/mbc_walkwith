import { usePageHarness } from "./support/page_harness";

import { describe, expect, test } from "bun:test";
import { nextTick } from "vue";

import { useDiscipleshipPageController } from "../src/features/discipleship/composables/use_discipleship_page_controller";
import { useDiscipleshipProgressDrafts } from "../src/features/discipleship/composables/use_discipleship_progress_drafts";
import { useLifePostsPageController } from "../src/features/life-posts/composables/use_life_posts_page_controller";
import { useReadingPlansPage } from "../src/features/reading-plans/composables/use_reading_plans_page";
import { useSermonsPageController } from "../src/features/sermons/composables/use_sermons_page_controller";

const api = usePageHarness();
const times = { createdAt: "2031-03-01T10:00:00.000Z", updatedAt: "2031-03-01T10:00:00.000Z" };
const page = (...items: object[]) => ({ items, nextCursor: null });

test("a registration command keeps the post's revision with the form it was opened with", async () => {
  const post = {
    id: "p1", revision: 3, sourceLocale: "en", type: "event", title: "Picnic", body: "First text", meta: "",
    iconName: "church", startsAt: times.createdAt, endsAt: null, visibility: "public", imageMediaId: null,
    imageUrl: null, sort: 0, ctaLabel: null, ctaUrl: null, registrationEnabled: true,
    registrationCapacity: null, registrationDeadline: null, registrationAllowCancellation: true,
    registrationMaxPartySize: 1, status: "draft", publishedAt: null, ...times
  };
  const registration = { id: "r1", lifePostId: "p1", attendeeName: "Ana", partySize: 1, status: "registered", ...times };
  let listed: object = post;
  api.on("GET /life-posts", () => page(listed));
  api.on("PATCH /life-posts/p1/registrations/r1", () => ({ ...registration, status: "cancelled" }));
  const life = api.runController(useLifePostsPageController);
  await api.settle();
  life.openPost(life.posts.value[0]!);
  // Another admin saved the text meanwhile.
  listed = { ...post, revision: 4, body: "Another admin's text", registrationSummary: { waitlistedCount: 7 } };
  life.updateRegistrationStatus({ registrationId: "r1", status: "cancelled" });
  await api.settle(40);
  expect(life.posts.value[0]!.revision).toBe(4);
  expect(life.selectedPost.value?.registrationSummary).toEqual(life.posts.value[0]!.registrationSummary);
  expect(life.form.body).toBe("First text");
  expect(life.selectedPost.value).toMatchObject({ revision: 3, body: "First text" });
});

describe("a reading plan's day number", () => {
  const plan = { id: "a", title: "A", description: "", status: "draft", visibility: "public", locale: "en", durationDays: 9, ...times };
  const day = (dayNumber: number) => ({ id: `d${dayNumber}`, planId: "a", dayNumber, references: [], ...times });

  async function openPlan() {
    let days = [1, 2, 3, 4].map(day);
    api.on("GET /reading-plans/a/days", () => ({ items: days }));
    api.on("PATCH /reading-plans/a", ({ body }) => ({ ...plan, ...(body as object) }));
    api.on("POST /reading-plans/a/days", ({ body }) => {
      const saved = { ...day((body as { dayNumber: number }).dayNumber), ...(body as object) };
      days = [...days.filter((item) => item.dayNumber !== saved.dayNumber), saved];
      return saved;
    });
    const plans = api.runController(useReadingPlansPage);
    plans.selectPlan(plan as never);
    await api.settle();
    expect(plans.dayForm.dayNumber).toBe(5);
    return { plans, addDay: (dayNumber: number) => (days = [...days, day(dayNumber)]) };
  }

  test("stays as typed when the plan is saved, chosen again or its days reload", async () => {
    const { plans, addDay } = await openPlan();
    plans.dayForm.dayNumber = 3;
    plans.planForm.title = "Renamed";
    plans.savePlan();
    await api.settle(40);
    expect(plans.selectedPlan.value?.title).toBe("Renamed");
    expect(plans.dayForm.dayNumber).toBe(3);
    plans.selectPlan(plan as never);
    expect(plans.dayForm.dayNumber).toBe(3);
    addDay(5);
    await plans.daysQuery.refetch();
    await nextTick();
    expect(plans.dayForm.dayNumber).toBe(3);
  });

  test("moves on to the next free day by itself, also after a revised day is saved", async () => {
    const { plans, addDay } = await openPlan();
    addDay(5);
    await plans.daysQuery.refetch();
    await nextTick();
    expect(plans.dayForm.dayNumber).toBe(6);
    expect(plans.editor.isDirty.value).toBe(false);
    Object.assign(plans.dayForm, { dayNumber: 3, bookId: "MRK" });
    plans.saveDay();
    await api.settle(40);
    expect(plans.dayErrorMessage.value).toBe("");
    expect(plans.dayForm.dayNumber).toBe(6);
    expect(plans.editor.isDirty.value).toBe(false);
  });

  test("counts as unsaved once typed", async () => {
    const { plans } = await openPlan();
    expect(plans.editor.isFormDirty("day")).toBe(false);
    plans.dayForm.dayNumber = 3;
    expect(plans.editor.isFormDirty("day")).toBe(true);
  });
});

describe("a discipleship assignment's progress", () => {
  const journey = { id: "j1", title: "Path", description: "", status: "active", stageCount: 0, taskCount: 2, assignedCount: 1, ...times };
  const task = (id: string) => ({ id, journeyId: "j1", stageId: null, title: id, description: "", referenceType: "sermon", position: 0, ...times });
  const assignment = {
    id: "a1", journeyId: "j1", journeyTitle: "Path", userId: "m1", status: "not_started", sourceType: "member",
    progress: [], completedTaskCount: 0, taskTotalCount: 2, ...times
  };

  async function openProgress() {
    let listed: object[] = [assignment];
    api.on("GET /discipleship/journeys/j1/tasks", () => ({ items: [task("t1"), task("t2")] }));
    api.on("GET /discipleship/assignments", () => page(...listed));
    api.on("PATCH /discipleship/assignments/a1/tasks/t1", ({ body }) => {
      // In progress now, so no longer among those not started.
      listed = [];
      return { id: "g1", assignmentId: "a1", taskId: "t1", completedAt: null, ...(body as object), updatedAt: "2031-03-02T10:00:00.000Z" };
    });
    const path = api.runController(() => {
      const controller = useDiscipleshipPageController();
      const progress = useDiscipleshipProgressDrafts({
        drawer: controller.progressDrawer,
        assignment: () => controller.progressAssignment.value,
        tasks: () => controller.tasks.value
      });
      return { ...controller, progress };
    });
    path.selectJourney(journey as never);
    await api.settle();
    path.openProgress(path.assignments.value[0]!);
    await nextTick();
    return path;
  }

  test("stays open with the other tasks' edits when the filtered list drops it, and can be saved on", async () => {
    const path = await openProgress();
    const draft = (index: number) => path.progress.taskRows.value[index]!.draft;
    draft(0).status = "completed";
    draft(1).note = "Meeting set";
    path.updateProgress({ assignmentId: "a1", taskId: "t1", status: "completed", note: "" });
    await api.settle(40);
    expect(path.assignments.value).toEqual([]);
    expect(path.progressDrawer.value).toBe(true);
    expect(path.progressAssignment.value?.completedTaskCount).toBe(1);
    expect(path.progress.isTaskDirty("t1", draft(0))).toBe(false);
    expect(draft(1).note).toBe("Meeting set");
    path.progress.editor.drawer.value = false;
    expect(path.progress.editor.confirmOpen.value).toBe(true);
    path.progress.editor.confirmOpen.value = false;
    path.updateProgress({ assignmentId: "a1", taskId: "t2", status: "available", note: "Meeting set" });
    await api.settle();
    expect(api.sent.filter(({ method }) => method === "PATCH")).toHaveLength(2);
  });

  test("closes with its journey, and opened again shows what is saved", async () => {
    const path = await openProgress();
    path.progress.taskRows.value[1]!.draft.note = "Discarded";
    path.progress.editor.drawer.value = false;
    path.progress.editor.confirmDiscard();
    await nextTick();
    path.openProgress(path.assignments.value[0]!);
    await nextTick();
    expect(path.progress.taskRows.value[1]!.draft.note).toBe("");
    path.newJourney();
    await nextTick();
    expect(path.progressDrawer.value).toBe(false);
  });
});

test("a sermon read before a save does not put the older sermon back", async () => {
  const sermon = {
    id: "s1", revision: 1, title: "Grace", sourceLocale: "en", speaker: "Pastor", sermonDate: "2031-03-02",
    series: null, topics: [], primaryReference: null, summary: null, transcript: null, reviewMarkdown: null,
    outline: [], references: [], status: "draft", audio: { status: "missing" }, ...times
  };
  let answerRead = () => {};
  const held = new Promise<void>((resolve) => (answerRead = resolve));
  api.on("GET /sermons/s1", async () => (await held, sermon));
  api.on("PATCH /sermons/s1", ({ body }) => ({ ...sermon, ...(body as object), revision: 2 }));
  const sermons = api.runController(useSermonsPageController);
  sermons.openSermon(sermon as never);
  const reading = sermons.refreshSelectedSermonWorkflow();
  sermons.editForm.title = "Grace and peace";
  sermons.saveCurrentSermon();
  await api.settle(40);
  expect(sermons.selectedSermon.value?.revision).toBe(2);
  answerRead();
  await reading;
  expect(sermons.selectedSermon.value?.revision).toBe(2);
  expect(sermons.editForm.title).toBe("Grace and peace");
});
