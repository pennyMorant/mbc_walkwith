import { FailedAnswer, usePageHarness } from "./support/page_harness";

import type {
  Course,
  DiscipleshipJourney,
  MinistryGroup,
  NewcomerProfile
} from "@mbc/api-contracts";
import { describe, expect, test } from "bun:test";

import { useCoursePageController } from "../src/features/courses/composables/use_course_page_controller";
import { useDiscipleshipPageController } from "../src/features/discipleship/composables/use_discipleship_page_controller";
import { useGroupMinistryPage } from "../src/features/groups/composables/use_group_ministry_page";
import { useNewcomerPage } from "../src/features/newcomers/composables/use_newcomer_page";
import { useServingPage } from "../src/features/serving/composables/use_serving_page";

const api = usePageHarness();

type Body = Record<string, unknown> & { clientRequestId?: string };
type FormUnderTest = {
  /** The create, which the reads after a refusal reload. */
  path: string;
  /** What the backend adds to the details it was sent. */
  answer: object;
  open: () => {
    /** Starts a new record, where a saved one stays open for editing. */
    startNew?: () => void;
    fill: () => void;
    /** Changes one of the details fill entered. */
    edit: () => void;
    submit: () => void;
  };
};

const id = "00000000-0000-4000-8000-000000000001";
const times = {
  createdAt: "2026-07-01T00:00:00.000Z",
  updatedAt: "2026-07-01T00:00:00.000Z"
};
const course = {
  id,
  title: "Foundations",
  description: "",
  teacherName: "",
  location: "",
  scheduleText: "",
  visibility: "members",
  status: "open",
  capacity: null,
  enrolledCount: 0,
  lessonCount: 0,
  myEnrollmentStatus: null,
  myCompletedLessonCount: 0,
  lessons: [],
  ...times
} as Course;
const journey = {
  id,
  title: "First steps",
  description: "",
  status: "active",
  ...times
} as DiscipleshipJourney;
const group = {
  id,
  name: "Young adults",
  description: "",
  meetingTime: "",
  location: "",
  leaderName: "",
  visibility: "members",
  status: "active",
  capacity: null,
  memberCount: 0,
  myApplicationId: null,
  myApplicationStatus: null,
  myMembershipStatus: null,
  ...times
} as MinistryGroup;
const newcomer = {
  id,
  status: "new",
  assigneeName: "",
  preferredLanguage: "en",
  interest: "",
  nextFollowUpAt: null,
  conversionStatus: "none",
  linkedMemberUserId: null
} as NewcomerProfile;
const role = {
  id,
  teamId: id,
  name: "Greeter",
  description: "",
  status: "active",
  ...times
};

const forms: Record<string, FormUnderTest> = {
  course: {
    path: "/courses",
    answer: course,
    open: () => {
      const page = api.runController(useCoursePageController);
      return {
        startNew: page.newCourse,
        fill: () => (page.form.title = "Foundations"),
        edit: () => (page.form.title = "Foundations II"),
        submit: page.saveCourse
      };
    }
  },
  "course lesson": {
    path: `/courses/${id}/lessons`,
    answer: { id, courseId: id, ...times },
    open: () => {
      const page = api.runController(useCoursePageController);
      page.selectCourse(course);
      return {
        fill: () => (page.lessonForm.title = "Lesson"),
        edit: () => (page.lessonForm.title = "Longer lesson"),
        submit: page.createLesson
      };
    }
  },
  "discipleship journey": {
    path: "/discipleship/journeys",
    answer: journey,
    open: () => {
      const page = api.runController(useDiscipleshipPageController);
      return {
        startNew: page.newJourney,
        fill: () => (page.journeyForm.title = "First steps"),
        edit: () => (page.journeyForm.title = "Next steps"),
        submit: page.saveJourney
      };
    }
  },
  "discipleship stage": {
    path: `/discipleship/journeys/${id}/stages`,
    answer: { id, journeyId: id, ...times },
    open: () => {
      const page = api.runController(useDiscipleshipPageController);
      page.selectJourney(journey);
      return {
        fill: () => (page.stageForm.title = "Stage"),
        edit: () => (page.stageForm.title = "Longer stage"),
        submit: page.addStage
      };
    }
  },
  "discipleship task": {
    path: `/discipleship/journeys/${id}/tasks`,
    answer: { id, journeyId: id, ...times },
    open: () => {
      const page = api.runController(useDiscipleshipPageController);
      page.selectJourney(journey);
      return {
        fill: () => (page.taskForm.title = "Task"),
        edit: () => (page.taskForm.title = "Longer task"),
        submit: page.addTask
      };
    }
  },
  "discipleship assignment": {
    path: "/discipleship/assignments",
    answer: {
      id,
      status: "not_started",
      startedAt: null,
      completedAt: null,
      taskTotalCount: 0,
      completedTaskCount: 0,
      progress: [],
      ...times
    },
    open: () => {
      const page = api.runController(useDiscipleshipPageController);
      page.selectJourney(journey);
      return {
        fill: () => (page.assignmentForm.userId = "member-1"),
        edit: () => (page.assignmentForm.assigneeName = "Pastor Lee"),
        submit: page.assignJourney
      };
    }
  },
  group: {
    path: "/groups",
    answer: group,
    open: () => {
      const page = api.runController(useGroupMinistryPage);
      return {
        startNew: page.newGroup,
        fill: () => (page.form.name = "Young adults"),
        edit: () => (page.form.name = "Young families"),
        submit: page.saveGroup
      };
    }
  },
  "group material": {
    path: `/groups/${id}/materials`,
    answer: { id, groupId: id, ...times },
    open: () => {
      const page = api.runController(useGroupMinistryPage);
      page.selectGroup(group);
      return {
        fill: () =>
          Object.assign(page.materialForm, { title: "Guide", materialId: "g-1" }),
        edit: () => (page.materialForm.title = "Longer guide"),
        submit: page.createMaterial
      };
    }
  },
  "newcomer follow-up": {
    path: `/newcomers/${id}/follow-ups`,
    answer: {
      id,
      newcomerId: id,
      authorAdminUserId: null,
      authorName: "",
      completedAt: null,
      ...times
    },
    open: () => {
      const page = api.runController(useNewcomerPage);
      page.openNewcomer(newcomer);
      return {
        fill: () => (page.followUpForm.note = "Called"),
        edit: () => (page.followUpForm.note = "Called twice"),
        submit: page.addFollowUp
      };
    }
  },
  "serving team": {
    path: "/serving/teams",
    answer: { id, ...times },
    open: () => {
      const page = api.runController(useServingPage);
      return {
        fill: () => (page.teamForm.name = "Welcome"),
        edit: () => (page.teamForm.name = "Worship"),
        submit: page.createTeam
      };
    }
  },
  "serving role": {
    path: "/serving/roles",
    answer: { id, ...times },
    open: () => {
      const page = api.runController(useServingPage);
      return {
        fill: () => Object.assign(page.roleForm, { teamId: id, name: "Greeter" }),
        edit: () => (page.roleForm.name = "Usher"),
        submit: page.createRole
      };
    }
  },
  "serving assignment": {
    path: "/serving/assignments",
    answer: {
      id,
      teamName: "Welcome",
      roleName: "Greeter",
      memberDisplayName: "Synthetic Member",
      memberEmail: "synthetic-member@example.com",
      responseNote: "",
      ...times
    },
    open: () => {
      const page = api.runController(useServingPage);
      return {
        fill: () =>
          Object.assign(page.assignmentForm, {
            teamId: id,
            roleId: id,
            userId: "member-1",
            title: "Welcome desk",
            startsAt: "2032-02-01T09:00"
          }),
        edit: () => (page.assignmentForm.note = "Come early"),
        submit: page.createAssignment
      };
    }
  },
  "serving availability": {
    path: "/serving/availability",
    answer: { id, ...times },
    open: () => {
      const page = api.runController(useServingPage);
      return {
        fill: () =>
          Object.assign(page.availabilityForm, {
            userId: "member-1",
            startsAt: "2032-02-01T09:00",
            endsAt: "2032-02-01T11:00"
          }),
        edit: () => (page.availabilityForm.note = "Mornings"),
        submit: page.createAvailability
      };
    }
  }
};

describe.each(Object.keys(forms))("the %s form", (name) => {
  const { path, answer, open } = forms[name]!;

  /** Opens the form; `next` is what the backend answers the creates with. */
  async function openForm(next: Array<"lost" | "refused" | "saved">) {
    api.on("GET /serving/roles", () => ({ items: [role] }));
    api.on(`POST ${path}`, async ({ body }) => {
      const result = next.shift();
      await Bun.sleep(5);
      if (result === "lost") throw new FailedAnswer(500, "internal_error");
      if (result === "refused") throw new FailedAnswer(409, "idempotency_conflict");
      return { ...answer, ...(body as object) };
    });
    const form = open();
    await api.settle();
    form.startNew?.();
    return form;
  }
  const creates = () =>
    api.sent
      .filter((request) => request.method === "POST" && request.path === path)
      .map((request) => request.body as Body);

  test("keeps its id for a retry, and has a new one after the create", async () => {
    const form = await openForm(["lost", "saved", "saved"]);
    form.fill();
    form.submit();
    await api.settle(40);
    form.submit();
    await api.settle(40);
    form.startNew?.();
    form.fill();
    form.submit();
    await api.settle(40);

    const [lost, retried, next] = creates() as [Body, Body, Body];
    expect(creates()).toHaveLength(3);
    expect(lost.clientRequestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(retried).toEqual(lost);
    expect(next.clientRequestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(next.clientRequestId).not.toBe(lost.clientRequestId);
  });

  test("submits again under a new id what was typed when its id was refused", async () => {
    const form = await openForm(["lost", "refused", "saved"]);
    form.fill();
    form.submit();
    await api.settle(40);
    form.edit();
    form.submit();
    await api.settle(40);
    const reads = api.sent.filter(
      (request) => request.method === "GET" && request.path === path
    ).length;
    form.submit();
    await api.settle(40);

    const [lost, refused, again] = creates() as [Body, Body, Body];
    expect(refused.clientRequestId).toBe(lost.clientRequestId);
    expect(again.clientRequestId).not.toBe(refused.clientRequestId);
    expect({ ...again, clientRequestId: "" }).toEqual({
      ...refused,
      clientRequestId: ""
    });
    // The list that holds the record the id made was read again.
    expect(reads).toBeGreaterThan(1);
  });
});

/** Their form stays open with what was typed while the create ran. */
describe.each([
  "course lesson",
  "group material",
  "serving team",
  "serving role",
  "serving assignment",
  "serving availability"
])("a %s form edited while its create runs", (name) => {
  const { path, answer, open } = forms[name]!;

  test("submits the edited details as the next record", async () => {
    api.on("GET /serving/roles", () => ({ items: [role] }));
    api.on(`POST ${path}`, async ({ body }) => {
      await Bun.sleep(10);
      return { ...answer, ...(body as object) };
    });
    const form = open();
    await api.settle();
    form.startNew?.();
    form.fill();
    form.submit();
    await api.settle(2);
    form.edit();
    await api.settle(50);
    form.submit();
    await api.settle(50);

    const [first, second] = api.sent
      .filter((request) => request.method === "POST" && request.path === path)
      .map((request) => request.body as Body);
    expect(second!.clientRequestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(second!.clientRequestId).not.toBe(first!.clientRequestId);
  });
});

/** Its drawer turns into the new record; what was edited meanwhile stays. */
describe.each(["course", "group"])("a %s edited while its create runs", (name) => {
  const { path, answer, open } = forms[name]!;

  test("saves the edit to the record it made", async () => {
    api.on(`POST ${path}`, async ({ body }) => {
      await Bun.sleep(10);
      return { ...answer, ...(body as object) };
    });
    const form = open();
    await api.settle();
    form.startNew?.();
    form.fill();
    form.submit();
    await api.settle(2);
    form.edit();
    await api.settle(50);
    form.submit();
    await api.settle(20);

    const writes = api.sent.filter((request) => request.method !== "GET");
    expect(writes.map(({ method, path: to }) => `${method} ${to}`)).toEqual([
      `POST ${path}`,
      `PATCH ${path}/${id}`
    ]);
    const [first, second] = writes.map((request) => request.body as Body);
    const field = name === "course" ? "title" : "name";
    expect(second![field]).not.toBe(first![field]);
  });
});

describe("saving an existing record", () => {
  test("sends no submission id", async () => {
    api.on(`PATCH /courses/${id}`, () => course);
    api.on(`PATCH /groups/${id}`, () => group);
    api.on(`PATCH /discipleship/journeys/${id}`, () => journey);
    const courses = api.runController(useCoursePageController);
    courses.selectCourse(course);
    courses.editCourse();
    courses.saveCourse();
    const groups = api.runController(useGroupMinistryPage);
    groups.editGroup(group);
    groups.saveGroup();
    const discipleship = api.runController(useDiscipleshipPageController);
    discipleship.selectJourney(journey);
    discipleship.saveJourney();
    await api.settle(40);

    const updates = api.sent.filter((request) => request.method === "PATCH");
    expect(updates).toHaveLength(3);
    for (const update of updates) {
      expect(update.body).not.toHaveProperty("clientRequestId");
    }
  });
});
