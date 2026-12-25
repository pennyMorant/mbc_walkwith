import { usePageHarness } from "./support/page_harness";

import { useQueryClient } from "@tanstack/vue-query";
import { describe, expect, test } from "bun:test";

import { useBibleKnowledgePage } from "../src/features/bible-knowledge/composables/use_bible_knowledge_page";
import { useCoursePageController } from "../src/features/courses/composables/use_course_page_controller";
import { useGivingCommands } from "../src/features/giving/composables/use_giving_commands";
import { useGroupMinistryPage } from "../src/features/groups/composables/use_group_ministry_page";

const api = usePageHarness();
const times = {
  createdAt: "2031-03-01T10:00:00.000Z",
  updatedAt: "2031-03-01T10:00:00.000Z"
};
const course = {
  id: "c1", enrolledCount: 0, lessonCount: 0, myEnrollmentStatus: null,
  myCompletedLessonCount: 0, lessons: [], ...times
};
const group = {
  id: "g1", memberCount: 0, myApplicationId: null, myApplicationStatus: null,
  myMembershipStatus: null, ...times
};

/** A save whose answer waits until the test lets it through. */
function heldSave(route: string, extra: object) {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  api.on(route, async ({ body }) => {
    await held;
    return { ...(body as object), ...extra };
  });
  return async () => {
    release();
    await api.settle(40);
  };
}

type Editor = {
  drawer: { value: boolean };
  editor: { confirmOpen: { value: boolean }; confirmDiscard: () => void };
};
function close(page: Editor) {
  page.drawer.value = false;
  if (page.editor.confirmOpen.value) page.editor.confirmDiscard();
  expect(page.drawer.value).toBe(false);
}

describe("a drawer closed while its save runs", () => {
  test("a new course stays closed", async () => {
    const answer = heldSave("POST /courses", course);
    const page = api.runController(useCoursePageController);
    page.newCourse();
    page.form.title = "Alpha";
    page.saveCourse();
    await api.settle();
    close(page);
    await answer();
    expect(page.drawer.value).toBe(false);
    expect(page.selectedCourse.value).toBeNull();
  });

  test("a new group stays closed", async () => {
    const answer = heldSave("POST /groups", group);
    const page = api.runController(useGroupMinistryPage);
    page.newGroup();
    page.form.name = "Alpha";
    page.saveGroup();
    await api.settle();
    close(page);
    await answer();
    expect(page.drawer.value).toBe(false);
    expect(page.selectedGroup.value).toBeNull();
  });

  test("a course left open still opens as the saved course", async () => {
    const answer = heldSave("POST /courses", course);
    const page = api.runController(useCoursePageController);
    page.newCourse();
    page.form.title = "Alpha";
    page.saveCourse();
    await api.settle();
    await answer();
    expect(page.drawer.value).toBe(true);
    expect(page.selectedCourse.value?.id).toBe("c1");
  });

  test("a second new Bible knowledge entry is not replaced by the first", async () => {
    const answer = heldSave("POST /bible-knowledge", times);
    const page = api.runController(useBibleKnowledgePage);
    page.newEntity();
    Object.assign(page.form, { id: "peter", name: "Peter", category: "Apostle" });
    page.saveEntity();
    await api.settle();
    expect(page.saveMutation.isPending.value).toBe(true);
    close(page);
    page.newEntity();
    page.form.name = "Paul";
    await answer();
    expect(page.saveMutation.isSuccess.value).toBe(true);
    expect(page.selectedEntity.value).toBeNull();
    expect(page.form.name).toBe("Paul");
  });

  test("another giving fund keeps its own form", async () => {
    const answer = heldSave("POST /giving/funds", { id: "f1", ...times });
    const page = api.runController(() =>
      useGivingCommands({
        appliedTransactionFilters: {} as never,
        reloadStatements: async () => undefined,
        currentYear: 2031,
        queryClient: useQueryClient(),
        statementFilters: {} as never
      })
    );
    page.newFund();
    page.fundForm.code = "missions";
    page.fundForm.name = "Missions";
    page.saveFund();
    await api.settle();
    expect(page.isSavingFund.value).toBe(true);
    page.newFund();
    page.fundForm.name = "Building";
    await answer();
    expect(page.selectedFund.value).toBeNull();
    expect(page.fundForm.name).toBe("Building");
  });
});
