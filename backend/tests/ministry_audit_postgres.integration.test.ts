import { randomUUID } from "node:crypto";
import {
  courseCreateRequestSchema,
  ministryGroupCreateRequestSchema
} from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import {
  ministryFixture,
  type MinistryFixture
} from "./ministry_postgres_fixture.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

const note = "Synthetic note that stays out of audit rows.";

type AuditedChange = {
  action: string;
  actor: "admin" | "member";
  prepare?: (fixture: MinistryFixture) => Promise<string>;
  run: (fixture: MinistryFixture, prepared: string) => Promise<unknown>;
  // The fields of the row beside the ids.
  after: Record<string, unknown>;
  before?: Record<string, unknown>;
};

const assigned = async (fixture: MinistryFixture) =>
  (await fixture.assign()).id;

/**
 * Every group, course and serving change commits with its audit row: when
 * the audit insert fails, no row changed, and the retry makes the change
 * once and audits it once.
 */
const changes: AuditedChange[] = [
  {
    action: "group.create",
    actor: "admin",
    run: ({ groups, named, adminId }) =>
      groups.create(
        ministryGroupCreateRequestSchema.parse({
          clientRequestId: randomUUID(),
          name: named,
          visibility: "members",
          status: "draft",
          capacity: 4
        }),
        adminId
      ),
    after: {
      status: "draft",
      visibility: "members",
      capacity: 4,
      memberCount: 0
    }
  },
  {
    action: "group.update",
    actor: "admin",
    prepare: ({ join }) => join(),
    run: ({ groups, groupId, adminId }) =>
      groups.update(groupId, { status: "paused", capacity: 9 }, adminId),
    before: {
      status: "active",
      visibility: "members",
      capacity: null,
      memberCount: 1
    },
    after: {
      status: "paused",
      visibility: "members",
      capacity: 9,
      memberCount: 1
    }
  },
  {
    action: "group.material.assign",
    actor: "admin",
    run: ({ groups, groupId, adminId }) =>
      groups.createMaterialAssignment(
        groupId,
        {
          clientRequestId: randomUUID(),
          materialType: "manual",
          materialId: "synthetic-material",
          title: "Synthetic material",
          status: "assigned"
        },
        adminId
      ),
    after: {
      materialType: "manual",
      materialId: "synthetic-material",
      status: "assigned",
      dueAt: null
    }
  },
  {
    action: "group.material.update",
    actor: "admin",
    prepare: async (fixture) => (await assignMaterial(fixture)).id,
    run: ({ groups, groupId, adminId }, materialId) =>
      groups.updateMaterialAssignment(
        groupId,
        materialId,
        { status: "completed" },
        adminId
      ),
    after: {
      materialType: "manual",
      materialId: "synthetic-material",
      status: "completed",
      dueAt: null
    }
  },
  {
    action: "group.attendance.upsert",
    actor: "admin",
    prepare: ({ join }) => join(),
    run: ({ groups, groupId, user, adminId }) =>
      groups.upsertAttendanceRecord(
        groupId,
        {
          meetingDate: "2032-01-04T18:00:00.000Z",
          memberUserId: user.id,
          status: "present",
          note
        },
        adminId
      ),
    after: {
      meetingDate: "2032-01-04T18:00:00.000Z",
      status: "present",
      hasNote: true
    }
  },
  {
    action: "course.create",
    actor: "admin",
    run: ({ courses, named, adminId }) =>
      courses.create(
        courseCreateRequestSchema.parse({
          clientRequestId: randomUUID(),
          title: named,
          visibility: "public",
          status: "draft",
          capacity: 5
        }),
        adminId
      ),
    after: {
      status: "draft",
      visibility: "public",
      capacity: 5,
      enrolledCount: 0,
      lessonCount: 0
    }
  },
  {
    action: "course.update",
    actor: "admin",
    prepare: enrolled,
    run: ({ courses, courseId, adminId }) =>
      courses.update(courseId, { status: "closed", capacity: 3 }, adminId),
    before: {
      status: "open",
      visibility: "members",
      capacity: null,
      enrolledCount: 1,
      lessonCount: 0
    },
    after: {
      status: "closed",
      visibility: "members",
      capacity: 3,
      enrolledCount: 1,
      lessonCount: 0
    }
  },
  {
    action: "course.lesson.create",
    actor: "admin",
    run: createLesson,
    after: { status: "scheduled", position: 2 }
  },
  {
    action: "course.lesson.update",
    actor: "admin",
    prepare: async (fixture) =>
      (await createLesson({ ...fixture, adminId: fixture.setupId })).id,
    run: ({ courses, courseId, adminId }, lessonId) =>
      courses.updateLesson(
        courseId,
        lessonId,
        { status: "published", position: 1 },
        adminId
      ),
    after: { status: "published", position: 1 }
  },
  {
    action: "course.enrollment.update",
    actor: "admin",
    prepare: enrolled,
    run: ({ courses, courseId, adminId }, enrollmentId) =>
      courses.updateEnrollment(
        courseId,
        enrollmentId,
        { status: "completed" },
        adminId
      ),
    after: { status: "completed", completedLessonCount: 0 }
  },
  {
    action: "serving.team.create",
    actor: "admin",
    run: ({ serving, named, adminId }) =>
      serving.createTeam({ clientRequestId: randomUUID(), name: named, description: "", status: "paused" }, adminId),
    after: { status: "paused" }
  },
  {
    action: "serving.team.update",
    actor: "admin",
    run: ({ serving, teamId, adminId }) =>
      serving.updateTeam(teamId, { status: "archived" }, adminId),
    after: { status: "archived" }
  },
  {
    action: "serving.role.create",
    actor: "admin",
    run: ({ serving, teamId, named, adminId }) =>
      serving.createRole(
        { clientRequestId: randomUUID(), teamId, name: named, description: "", status: "active" },
        adminId
      ),
    after: { status: "active" }
  },
  {
    action: "serving.role.update",
    actor: "admin",
    run: ({ serving, roleId, adminId }) =>
      serving.updateRole(roleId, { status: "paused" }, adminId),
    after: { status: "paused" }
  },
  {
    action: "serving.assignment.create",
    actor: "admin",
    run: ({ serving, teamId, roleId, user, adminId }) =>
      serving.createAssignment(
        {
          clientRequestId: randomUUID(),
          teamId,
          roleId,
          userId: user.id,
          title: "Synthetic assignment",
          startsAt: "2032-02-01T09:00:00.000Z",
          location: "",
          status: "scheduled",
          note
        },
        adminId
      ),
    after: { status: "scheduled", startsAt: "2032-02-01T09:00:00.000Z" }
  },
  {
    action: "serving.assignment.update",
    actor: "admin",
    prepare: assigned,
    run: ({ serving, adminId }, assignmentId) =>
      serving.updateAssignment(
        assignmentId,
        { status: "cancelled", note },
        adminId
      ),
    after: { status: "cancelled", startsAt: "2032-02-01T09:00:00.000Z" }
  },
  {
    action: "serving.assignment.confirm",
    actor: "member",
    prepare: assigned,
    run: ({ serving, user }, assignmentId) =>
      serving.confirmAssignment(assignmentId, user.id, {}),
    after: {
      status: "confirmed",
      startsAt: "2032-02-01T09:00:00.000Z",
      hasResponseNote: false
    }
  },
  {
    action: "serving.assignment.leave_request",
    actor: "member",
    prepare: assigned,
    run: ({ serving, user }, assignmentId) =>
      serving.requestLeave(assignmentId, user.id, { note }),
    after: {
      status: "declined",
      startsAt: "2032-02-01T09:00:00.000Z",
      hasResponseNote: true
    }
  },
  ...(["admin", "member"] as const).flatMap((actor): AuditedChange[] => [
    {
      action: "serving.availability.create",
      actor,
      run: ({ serving, user, adminId }) =>
        serving.createAvailability(
          user.id,
          {
            clientRequestId: randomUUID(),
            startsAt: "2032-03-01T09:00:00.000Z",
            endsAt: "2032-03-01T11:00:00.000Z",
            status: "available",
            note
          },
          actor === "admin" ? adminId : user.id
        ),
      after: {
        startsAt: "2032-03-01T09:00:00.000Z",
        endsAt: "2032-03-01T11:00:00.000Z",
        status: "available",
        hasNote: true
      }
    },
    {
      action: "serving.assignment.check_in",
      actor,
      prepare: assigned,
      run: ({ serving, user, adminId }, assignmentId) =>
        actor === "admin"
          ? serving.adminCheckInAssignment(
              assignmentId,
              { status: "checked_in", note },
              adminId
            )
          : serving.checkInAssignment(assignmentId, user.id, {
              status: "checked_in",
              note
            }),
      after: { status: "checked_in", hasNote: true }
    }
  ])
];

describeIfDatabase("group, course and serving audits in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(changes)(
    "rolls back $action by the $actor with its failed audit and audits the retry once",
    async ({ action, actor, prepare, run, before, after }) => {
      const fixture = await ministryFixture(testDatabaseUrl!);
      const actorId = actor === "admin" ? fixture.adminId : fixture.user.id;
      const audits = async () =>
        (await fixture.auditRows(actorId)).filter(
          (row) => row.action === action
        );
      try {
        const prepared = (await prepare?.(fixture)) ?? "";
        const unchanged = await fixture.state();
        vi.spyOn(
          PostgresAuditRepository.prototype,
          "record"
        ).mockRejectedValueOnce(new Error("audit store unavailable"));
        await expect(run(fixture, prepared)).rejects.toThrow(
          "audit store unavailable"
        );
        await expect(fixture.state()).resolves.toEqual(unchanged);
        await expect(audits()).resolves.toEqual([]);

        const saved = (await run(fixture, prepared)) as { id: string };
        await expect(fixture.state()).resolves.not.toEqual(unchanged);
        const rows = await audits();
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
          resourceId: saved.id,
          beforeJson: before ? { id: saved.id, ...before } : null,
          afterJson: { id: saved.id, ...after }
        });
        expect(JSON.stringify(rows)).not.toContain(note);
      } finally {
        await fixture.cleanUp();
      }
    }
  );
});

function assignMaterial({ groups, groupId, setupId }: MinistryFixture) {
  return groups.createMaterialAssignment(
    groupId,
    {
      clientRequestId: randomUUID(),
      materialType: "manual",
      materialId: "synthetic-material",
      title: "Synthetic material",
      status: "assigned"
    },
    setupId
  );
}

async function enrolled({ courses, courseId, user }: MinistryFixture) {
  return (await courses.enroll(courseId, user, {})).enrollment.id;
}

function createLesson({
  courses,
  courseId,
  adminId
}: Pick<MinistryFixture, "courses" | "courseId" | "adminId">) {
  return courses.createLesson(
    courseId,
    {
      clientRequestId: randomUUID(),
      title: "Synthetic lesson",
      description: "",
      status: "scheduled",
      position: 2
    },
    adminId
  );
}
