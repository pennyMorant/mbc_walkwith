import { randomUUID } from "node:crypto";
import {
  courseUpsertRequestSchema,
  ministryGroupUpsertRequestSchema,
  type ServingAssignmentStatus
} from "@mbc/api-contracts";
import { afterAll, describe } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import type { CourseRepository } from "../src/modules/courses/course.repository.js";
import { InMemoryCourseRepository } from "../src/modules/courses/in-memory-course.repository.js";
import { PostgresCourseRepository } from "../src/modules/courses/postgres-course.repository.js";
import type { DiscipleshipRepository } from "../src/modules/discipleship/discipleship.repository.js";
import { InMemoryDiscipleshipRepository } from "../src/modules/discipleship/in-memory-discipleship.repository.js";
import { PostgresDiscipleshipRepository } from "../src/modules/discipleship/postgres-discipleship.repository.js";
import type { GroupRepository } from "../src/modules/groups/group.repository.js";
import { InMemoryGroupRepository } from "../src/modules/groups/in-memory-group.repository.js";
import { PostgresGroupRepository } from "../src/modules/groups/postgres-group.repository.js";
import { InMemoryMemberRepository } from "../src/modules/members/in-memory-member.repository.js";
import { InMemoryServingRepository } from "../src/modules/serving/in-memory-serving.repository.js";
import { PostgresServingRepository } from "../src/modules/serving/postgres-serving.repository.js";
import type { ServingRepository } from "../src/modules/serving/serving.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import {
  at,
  auditedByTest,
  itPagesOnceThrough,
  marker,
  rolledBack,
  rowTimes,
  writeRows,
  type PagedList
} from "./list_pages_test_support.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

type Repositories = {
  groups: GroupRepository;
  courses: CourseRepository;
  serving: ServingRepository;
  discipleship: DiscipleshipRepository;
};

const allow = () => {};
const syntheticMember = {
  memberDisplayName: "Synthetic Member",
  memberEmail: "synthetic-member@example.com"
};

async function saveGroup(
  groups: GroupRepository,
  name: string,
  visibility: "public" | "members" = "public"
) {
  const group = await groups.create(
    ministryGroupUpsertRequestSchema.parse({ name, visibility, status: "active" }),
    auditedByTest
  );
  return group.id;
}

async function apply(groups: GroupRepository, groupId: string) {
  const attempt = await groups.submitApplication(
    { groupId, userId: randomUUID(), ...syntheticMember },
    allow,
    auditedByTest
  );
  return attempt!.application;
}

async function join(groups: GroupRepository, groupId: string) {
  const { id, userId } = await apply(groups, groupId);
  await groups.transitionApplication(
    { groupId, applicationId: id, status: "approved" },
    allow,
    auditedByTest
  );
  return userId;
}

async function saveCourse(
  courses: CourseRepository,
  title: string,
  visibility: "public" | "members" = "public"
) {
  const course = await courses.create(
    courseUpsertRequestSchema.parse({ title, visibility, status: "open" }),
    auditedByTest
  );
  return course.id;
}

async function enroll(courses: CourseRepository, courseId: string) {
  const attempt = await courses.enroll(
    { courseId, userId: randomUUID(), ...syntheticMember },
    () => "enrolled",
    auditedByTest
  );
  return attempt!.enrollment.id;
}

async function servingRole(serving: ServingRepository) {
  const team = await serving.createTeam(
    { name: marker(), description: "", status: "active" },
    auditedByTest
  );
  const role = await serving.createRole(
    { teamId: team.id, name: marker(), description: "", status: "active" },
    auditedByTest
  );
  return { teamId: team.id, roleId: role!.id };
}

async function assign(
  serving: ServingRepository,
  role: { teamId: string; roleId: string },
  input: {
    userId: string;
    startsAt: string;
    title?: string;
    status?: ServingAssignmentStatus;
  }
) {
  const assignment = await serving.createAssignment(
    {
      ...role,
      ...syntheticMember,
      title: "Synthetic assignment",
      location: "",
      status: "scheduled",
      note: "",
      ...input
    },
    allow,
    auditedByTest
  );
  return assignment.id;
}

async function saveJourney(discipleship: DiscipleshipRepository, title: string) {
  const journey = await discipleship.createJourney(
    { title, description: "", status: "active" },
    auditedByTest
  );
  return journey.id;
}

async function saveJourneyAssignment(
  discipleship: DiscipleshipRepository,
  journeyId: string,
  userId: string
) {
  const assignment = await discipleship.createAssignment(
    { journeyId, userId, sourceType: "member", assigneeName: "" },
    allow,
    auditedByTest
  );
  return assignment.id;
}

const lists: PagedList<Repositories>[] = [
  {
    name: "groups for admins",
    async seed({ groups }) {
      const query = marker();
      const rows = await writeRows(() => saveGroup(groups, query));
      await saveGroup(groups, marker());
      return { rows, read: (page) => groups.list({ ...page, query }) };
    }
  },
  {
    name: "public groups",
    async seed({ groups }) {
      const query = marker();
      const rows = await writeRows(() => saveGroup(groups, query));
      await at(rowTimes[1], () => saveGroup(groups, query, "members"));
      return { rows, read: (page) => groups.listForPublic({ ...page, query }) };
    }
  },
  {
    name: "groups for a member",
    async seed({ groups }) {
      const query = marker();
      const rows = await writeRows((_, index) =>
        saveGroup(groups, query, index % 2 ? "members" : "public")
      );
      await saveGroup(groups, marker());
      const userId = randomUUID();
      return {
        rows,
        read: (page) => groups.listForMember({ ...page, query }, userId)
      };
    }
  },
  {
    name: "a group's applications",
    async seed({ groups }) {
      const groupId = await saveGroup(groups, marker());
      const rows = await writeRows(
        async () => (await apply(groups, groupId)).id
      );
      await at(rowTimes[1], () => join(groups, groupId));
      return {
        rows,
        read: (page) =>
          groups.listApplications(groupId, { ...page, status: "submitted" })
      };
    }
  },
  {
    name: "a group's memberships",
    idOf: (membership: { userId: string }) => membership.userId,
    async seed({ groups }) {
      const groupId = await saveGroup(groups, marker());
      const rows = await writeRows(() => join(groups, groupId));
      await join(groups, await saveGroup(groups, marker()));
      return { rows, read: (page) => groups.listMemberships(groupId, page) };
    }
  },
  {
    name: "a group's materials",
    async seed({ groups }) {
      const groupId = await saveGroup(groups, marker());
      const save = async (status: "assigned" | "completed") => {
        const material = await groups.createMaterialAssignment(
          groupId,
          {
            materialType: "manual",
            materialId: marker(),
            title: "Synthetic material",
            status
          },
          auditedByTest
        );
        return material.id;
      };
      const rows = await writeRows(() => save("assigned"));
      await at(rowTimes[1], () => save("completed"));
      return {
        rows,
        read: (page) =>
          groups.listMaterialAssignments(groupId, {
            ...page,
            status: "assigned"
          })
      };
    }
  },
  {
    name: "a group's attendance",
    async seed({ groups }) {
      const groupId = await saveGroup(groups, marker());
      const save = async (meetingDate: string, status: "present" | "absent") => {
        const record = await groups.upsertAttendanceRecord(
          groupId,
          {
            meetingDate,
            memberUserId: await join(groups, groupId),
            memberDisplayName: "Synthetic Member",
            status,
            note: ""
          },
          auditedByTest
        );
        return record!.id;
      };
      const rows = await writeRows((time) => save(time, "present"));
      await save(rowTimes[1], "absent");
      return {
        rows,
        read: (page) =>
          groups.listAttendanceRecords(groupId, { ...page, status: "present" })
      };
    }
  },
  {
    name: "courses for admins",
    async seed({ courses }) {
      const query = marker();
      const rows = await writeRows(() => saveCourse(courses, query));
      await saveCourse(courses, marker());
      return { rows, read: (page) => courses.list({ ...page, query }) };
    }
  },
  {
    name: "public courses",
    async seed({ courses }) {
      const query = marker();
      const rows = await writeRows(() => saveCourse(courses, query));
      await at(rowTimes[1], () => saveCourse(courses, query, "members"));
      return { rows, read: (page) => courses.listForPublic({ ...page, query }) };
    }
  },
  {
    name: "courses for a member",
    async seed({ courses }) {
      const query = marker();
      const rows = await writeRows((_, index) =>
        saveCourse(courses, query, index % 2 ? "members" : "public")
      );
      await saveCourse(courses, marker());
      const userId = randomUUID();
      return {
        rows,
        read: (page) => courses.listForMember({ ...page, query }, userId)
      };
    }
  },
  {
    name: "a course's enrollments",
    async seed({ courses }) {
      const courseId = await saveCourse(courses, marker());
      const rows = await writeRows(() => enroll(courses, courseId));
      await enroll(courses, await saveCourse(courses, marker()));
      return {
        rows,
        read: (page) =>
          courses.listEnrollments(courseId, { ...page, status: "enrolled" })
      };
    }
  },
  {
    name: "serving assignments, earliest first",
    order: "oldest_first",
    async seed({ serving }) {
      const role = await servingRole(serving);
      const query = marker();
      const rows = await writeRows((startsAt) =>
        assign(serving, role, { userId: randomUUID(), startsAt, title: query })
      );
      await assign(serving, role, {
        userId: randomUUID(),
        startsAt: rowTimes[1]
      });
      return { rows, read: (page) => serving.listAssignments({ ...page, query }) };
    }
  },
  {
    name: "a member's serving assignments, without cancelled ones",
    order: "oldest_first",
    async seed({ serving }) {
      const role = await servingRole(serving);
      const userId = randomUUID();
      const rows = await writeRows((startsAt) =>
        assign(serving, role, { userId, startsAt })
      );
      // Cancelled ones were dropped after the limit, leaving pages short.
      for (const startsAt of [rowTimes[0], rowTimes[1]]) {
        await assign(serving, role, { userId, startsAt, status: "cancelled" });
      }
      return {
        rows,
        read: (page) => serving.listAssignmentsForUser(userId, page)
      };
    }
  },
  {
    name: "serving availability, earliest first",
    order: "oldest_first",
    async seed({ serving }) {
      const userId = randomUUID();
      const save = async (user: string, startsAt: string) => {
        const record = await serving.createAvailability(
          user,
          {
            startsAt,
            endsAt: "2031-03-04T10:00:00.000Z",
            status: "available",
            note: ""
          },
          allow,
          auditedByTest
        );
        return record.id;
      };
      const rows = await writeRows((startsAt) => save(userId, startsAt));
      await save(randomUUID(), rowTimes[1]);
      return {
        rows,
        read: (page) => serving.listAvailability({ ...page, userId })
      };
    }
  },
  {
    name: "serving check-ins",
    async seed({ serving }) {
      const role = await servingRole(serving);
      const userId = randomUUID();
      const checkIn = async (user: string) => {
        const assignmentId = await assign(serving, role, {
          userId: user,
          startsAt: rowTimes[0]
        });
        const record = await serving.upsertCheckIn(
          assignmentId,
          { status: "checked_in", note: "" },
          allow,
          auditedByTest
        );
        return record!.id;
      };
      const rows = await writeRows(() => checkIn(userId));
      await at(rowTimes[1], () => checkIn(randomUUID()));
      return { rows, read: (page) => serving.listCheckIns({ ...page, userId }) };
    }
  },
  {
    name: "discipleship journeys",
    async seed({ discipleship }) {
      const query = marker();
      const rows = await writeRows(() => saveJourney(discipleship, query));
      await saveJourney(discipleship, marker());
      return {
        rows,
        read: (page) => discipleship.listJourneys({ ...page, query })
      };
    }
  },
  {
    name: "discipleship assignments",
    async seed({ discipleship }) {
      const userId = randomUUID();
      const journeyId = await saveJourney(discipleship, marker());
      const rows = await writeRows(() =>
        saveJourneyAssignment(discipleship, journeyId, userId)
      );
      await saveJourneyAssignment(discipleship, journeyId, randomUUID());
      return {
        rows,
        read: (page) => discipleship.listAssignments({ ...page, userId })
      };
    }
  }
];

describe("ministry list pages in memory", () => {
  itPagesOnceThrough(lists, (test) => {
    const audit = new InMemoryAuditRepository();
    return test({
      groups: new InMemoryGroupRepository(
        audit,
        new InMemoryMemberRepository(audit)
      ),
      courses: new InMemoryCourseRepository(audit),
      serving: new InMemoryServingRepository(audit),
      discipleship: new InMemoryDiscipleshipRepository(audit)
    });
  });
});

describeIfDatabase("ministry list pages in Postgres", () => {
  const managed = testDatabaseUrl ? createManagedDb(testDatabaseUrl) : null;
  afterAll(() => managed?.close());

  itPagesOnceThrough(lists, (test) =>
    rolledBack(managed!.db, (db) =>
      test({
        groups: new PostgresGroupRepository(db),
        courses: new PostgresCourseRepository(db),
        serving: new PostgresServingRepository(db),
        discipleship: new PostgresDiscipleshipRepository(db)
      })
    )
  );
});
