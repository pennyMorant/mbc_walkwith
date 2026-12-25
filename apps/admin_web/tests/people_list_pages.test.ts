import type { DiscipleshipJourney, MinistryGroup } from "@mbc/api-contracts";
import { useQueryClient } from "@tanstack/vue-query";
import { describe, expect, test } from "bun:test";
import { ref } from "vue";

import { usePageHarness } from "./support/page_harness";
import { renderComponent } from "./support/render_vue";
import { loadAllPages } from "../src/core/api/list_page";
import { useGroupNameOptions } from "../src/core/query/use_admin_name_options";
import type { ListPages } from "../src/core/query/use_paged_list_query";
import { useCourseCatalogQuery } from "../src/features/courses/composables/use_course_catalog_query";
import { useCourseWorkspaceQueries } from "../src/features/courses/composables/use_course_workspace_queries";
import { useDiscipleshipQueries } from "../src/features/discipleship/composables/use_discipleship_queries";
import { useGroupMinistryPage } from "../src/features/groups/composables/use_group_ministry_page";
import { useMemberListQuery } from "../src/features/members/composables/use_member_list_query";
import { useNewcomerListQuery } from "../src/features/newcomers/composables/use_newcomer_list_query";
import { usePrayerListQuery } from "../src/features/prayer/composables/use_prayer_list_query";
import { useServingWorkspaceState } from "../src/features/serving/composables/use_serving_workspace_state";

const api = usePageHarness();
const time = "2031-03-01T10:00:00.000Z";
const later = "2031-03-01T12:00:00.000Z";

/** A row with the fields of every list here; each schema keeps its own. */
function row(id: string, status: string, extra: object = {}) {
  return {
    id, status, name: `Name ${id}`, title: `Title ${id}`, displayName: `Name ${id}`,
    description: "", body: "", email: "row@example.com", roles: ["member"],
    appLocale: "en", fellowshipGroupId: null, visibility: "public", groupId: "g1",
    submitterName: "", meetingTime: "", location: "", leaderName: "", capacity: null,
    memberCount: 0, myApplicationId: null, myApplicationStatus: null,
    myMembershipStatus: null, userId: id, memberDisplayName: `Name ${id}`,
    memberEmail: "row@example.com", note: "", materialType: "manual", materialId: "m",
    dueAt: null, meetingDate: time, memberUserId: id, teacherName: "", scheduleText: "",
    enrolledCount: 0, lessonCount: 0, myEnrollmentStatus: null,
    myCompletedLessonCount: 0, lessons: [], courseId: "c1", completedLessonCount: 0,
    teamId: "t1", teamName: "Team", roleId: "r1", roleName: "Role", startsAt: time,
    endsAt: later, responseNote: "", assignmentId: `a-${id}`, checkedInAt: null,
    journeyId: "j1", taskTotalCount: 0, completedTaskCount: 0,
    createdAt: time, updatedAt: time, ...extra
  };
}

/** Three pages of one row each, whatever page size is asked for. */
function threePages(path: string, status: string, extra?: object) {
  api.on(`GET ${path}`, ({ url }) => {
    const cursor = url.searchParams.get("cursor");
    const page = cursor ? Number(cursor.replace("after-", "")) : 0;
    return {
      items: [row(`row-${page + 1}`, status, extra)],
      nextCursor: page < 2 ? `after-${page + 1}` : null
    };
  });
}

const cursorsSentTo = (path: string) =>
  api.sent
    .filter((request) => request.path === path)
    .map((request) => request.url.searchParams.get("cursor"));

type Listed = { rows: { value: { id?: string; userId?: string }[] }; pages: ListPages };

const group = row("g1", "active") as unknown as MinistryGroup;
const journey = row("j1", "active") as unknown as DiscipleshipJourney;
const t = (key: string) => key;

const lists: {
  name: string;
  path: string;
  status: string;
  open: () => Listed;
}[] = [
  {
    name: "members",
    path: "/members",
    status: "active",
    open: () => {
      const list = useMemberListQuery(useQueryClient());
      return { rows: list.members, pages: list.pages };
    }
  },
  {
    name: "newcomers",
    path: "/newcomers",
    status: "new",
    open: () => {
      const list = useNewcomerListQuery(useQueryClient());
      return { rows: list.newcomers, pages: list.pages };
    }
  },
  {
    name: "prayer requests",
    path: "/prayer-requests",
    status: "pending",
    open: () => {
      const list = usePrayerListQuery(useQueryClient());
      return { rows: list.requests, pages: list.pages };
    }
  },
  {
    name: "groups",
    path: "/groups",
    status: "active",
    open: () => {
      const page = useGroupMinistryPage();
      return { rows: page.groups, pages: page.groupPages };
    }
  },
  {
    name: "a group's applications",
    path: "/groups/g1/applications",
    status: "submitted",
    open: () => {
      const page = useGroupMinistryPage();
      page.selectGroup(group);
      return { rows: page.applications, pages: page.applicationPages };
    }
  },
  {
    name: "a group's materials",
    path: "/groups/g1/materials",
    status: "assigned",
    open: () => {
      const page = useGroupMinistryPage();
      page.selectGroup(group);
      return { rows: page.materials, pages: page.materialPages };
    }
  },
  {
    name: "a group's attendance",
    path: "/groups/g1/attendance",
    status: "present",
    open: () => {
      const page = useGroupMinistryPage();
      page.selectGroup(group);
      return { rows: page.attendance, pages: page.attendancePages };
    }
  },
  {
    name: "courses",
    path: "/courses",
    status: "open",
    open: () => {
      const list = useCourseCatalogQuery(useQueryClient());
      return { rows: list.courses, pages: list.pages };
    }
  },
  {
    name: "a course's enrollments",
    path: "/courses/c1/enrollments",
    status: "enrolled",
    open: () => {
      const list = useCourseWorkspaceQueries(ref("c1"), useQueryClient(), t);
      return { rows: list.enrollments, pages: list.enrollmentPages };
    }
  },
  {
    name: "serving availability",
    path: "/serving/availability",
    status: "available",
    open: () => {
      const page = useServingWorkspaceState(t);
      return { rows: page.availability, pages: page.availabilityPages };
    }
  },
  {
    name: "discipleship journeys",
    path: "/discipleship/journeys",
    status: "active",
    open: () => {
      const page = useDiscipleshipQueries(ref(null));
      return { rows: page.journeys, pages: page.journeyPages };
    }
  },
  {
    name: "discipleship assignments",
    path: "/discipleship/assignments",
    status: "in_progress",
    open: () => {
      const page = useDiscipleshipQueries(ref(journey));
      return { rows: page.assignments, pages: page.assignmentPages };
    }
  }
];

const ids = (rows: { id?: string }[]) => rows.map((item) => item.id);

describe("people list pages", () => {
  for (const { name, path, status, open } of lists) {
    test(`${name} load a page at a time, to the end`, async () => {
      threePages(path, status);
      const list = api.runController(open);
      await api.settle();
      expect(ids(list.rows.value)).toEqual(["row-1"]);
      expect(list.pages.more).toBe(true);
      list.pages.load();
      await api.settle();
      expect(ids(list.rows.value)).toEqual(["row-1", "row-2"]);
      list.pages.load();
      await api.settle();
      expect(ids(list.rows.value)).toEqual(["row-1", "row-2", "row-3"]);
      expect(list.pages.more).toBe(false);
      list.pages.load();
      await api.settle();
      expect(cursorsSentTo(path)).toEqual([null, "after-1", "after-2"]);
    });
  }

  test("care requests load a page at a time, to the end", async () => {
    threePages("/care-requests", "submitted", { privacyLevel: "pastoral_only" });
    const { default: CarePage } = await import(
      "../src/features/care/pages/CarePage.vue"
    );
    const { child } = await api.renderPage(CarePage);
    const pages = child("CareRequestResults").props.pages as ListPages;
    expect(pages.more).toBe(true);
    pages.load();
    await api.settle();
    pages.load();
    await api.settle();
    expect(pages.more).toBe(false);
    expect(cursorsSentTo("/care-requests")).toEqual([null, "after-1", "after-2"]);
  });

  test("serving lists load a page at a time while their pickers hold every row", async () => {
    threePages("/serving/members", "active");
    threePages("/serving/assignments", "scheduled");
    threePages("/serving/check-ins", "pending");
    const page = api.runController(() => useServingWorkspaceState(t));
    await api.settle(40);
    expect(ids(page.members.value)).toEqual(["row-1", "row-2", "row-3"]);
    expect(ids(page.assignmentDirectory.value)).toEqual(["row-1", "row-2", "row-3"]);
    // The arrival saved for an assignment is found on any page.
    page.checkInForm.assignmentId = "a-row-3";
    await api.settle();
    expect(page.checkInForm.status).toBe("pending");

    expect(ids(page.assignments.value)).toEqual(["row-1"]);
    expect(ids(page.checkIns.value)).toEqual(["row-1"]);
    page.assignmentPages.load();
    page.checkInPages.load();
    await api.settle();
    expect(ids(page.assignments.value)).toEqual(["row-1", "row-2"]);
    expect(ids(page.checkIns.value)).toEqual(["row-1", "row-2"]);
  });

  test("a group's whole roster is there to filter and take attendance from", async () => {
    threePages("/groups/g1/memberships", "active");
    const page = api.runController(useGroupMinistryPage);
    page.selectGroup(group);
    await api.settle(40);
    expect(page.memberships.value.map((item) => item.userId)).toEqual([
      "row-1", "row-2", "row-3"
    ]);
    page.membershipFilters.query = "name row-3";
    expect(page.filteredMemberships.value.map((item) => item.userId)).toEqual(["row-3"]);
  });

  test("group pickers offer the groups of every page", async () => {
    threePages("/groups", "active");
    const { options } = api.runController(() => useGroupNameOptions(true));
    await api.settle(40);
    expect(options.value.map((option) => option.value)).toEqual([
      "row-1", "row-2", "row-3"
    ]);
  });

  test("a changed filter starts again at the first page", async () => {
    threePages("/members", "active");
    const list = api.runController(() => useMemberListQuery(useQueryClient()));
    await api.settle();
    list.pages.load();
    await api.settle();
    list.filters.status = "active";
    await api.settle();
    expect(ids(list.members.value)).toEqual(["row-1"]);
    expect(cursorsSentTo("/members")).toEqual([null, "after-1", null]);
  });

  test("reading every page stops at a page that points to itself", async () => {
    const stuck = loadAllPages(async () => ({ items: [1], nextCursor: "same" }));
    await expect(stuck).rejects.toThrow("points to itself");
  });

  test("the list ends with a button only while more pages remain", async () => {
    const { default: AdminLoadMore } = await import("../src/core/ui/AdminLoadMore.vue");
    const { useI18n } = await import("../src/core/i18n/i18n");
    useI18n().setLocale("en");
    const render = (more: boolean) =>
      renderComponent(AdminLoadMore, {
        props: { pages: { more, loading: false, load() {} } }
      });
    expect(await render(true)).toContain("Load more");
    expect(await render(false)).not.toContain("Load more");
  });
});
