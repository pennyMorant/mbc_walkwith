import { randomUUID } from "node:crypto";
import {
  courseCreateRequestSchema,
  memberCreateRequestSchema,
  ministryGroupCreateRequestSchema
} from "@mbc/api-contracts";
import { eq, inArray, sql } from "drizzle-orm";

import { PostgresCourseRepository } from "../src/modules/courses/postgres-course.repository.js";
import { CourseService } from "../src/modules/courses/course.service.js";
import { GroupService } from "../src/modules/groups/group.service.js";
import { PostgresGroupRepository } from "../src/modules/groups/postgres-group.repository.js";
import { PostgresMemberRepository } from "../src/modules/members/postgres-member.repository.js";
import { PostgresServingRepository } from "../src/modules/serving/postgres-serving.repository.js";
import { ServingService } from "../src/modules/serving/serving.service.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import {
  courseEnrollments,
  courseLessons,
  courses
} from "../src/shared/db/schema/courses.js";
import {
  groupApplications,
  groupAttendanceRecords,
  groupMaterialAssignments,
  groupMemberships,
  ministryGroups
} from "../src/shared/db/schema/groups.js";
import { memberProfiles, users } from "../src/shared/db/schema/members.js";
import {
  servingAssignments,
  servingAvailabilityRecords,
  servingCheckIns,
  servingRoles,
  servingTeams
} from "../src/shared/db/schema/serving.js";

export type MinistryFixture = Awaited<ReturnType<typeof ministryFixture>>;

/**
 * One synthetic member, and the group, course, team and role they take part
 * in, behind the real services and repositories. `named` marks what a test
 * creates, so state() and cleanUp() find it.
 */
export async function ministryFixture(connectionString: string) {
  const { db, close } = createManagedDb(connectionString);
  const named = `Ministry ${randomUUID()}`;
  const adminId = randomUUID();
  const setupId = randomUUID();
  const members = new PostgresMemberRepository(db);
  const groups = new GroupService(new PostgresGroupRepository(db), members, {
    exists: async (_, id) => !id.startsWith("missing")
  });
  const coursesService = new CourseService(new PostgresCourseRepository(db));
  const serving = new ServingService(new PostgresServingRepository(db), members);
  const member = await members.create(
    memberCreateRequestSchema.parse({
      clientRequestId: randomUUID(),
      email: `ministry-${randomUUID()}@example.com`,
      displayName: "Synthetic Ministry Member"
    })
  );
  const user = {
    id: member.id,
    displayName: member.displayName,
    email: member.email
  };
  const createGroup = () =>
    groups.create(
      ministryGroupCreateRequestSchema.parse({
        clientRequestId: randomUUID(),
        name: named,
        visibility: "members",
        status: "active"
      }),
      setupId
    );
  const group = await createGroup();
  const course = await coursesService.create(
    courseCreateRequestSchema.parse({
      clientRequestId: randomUUID(),
      title: named,
      visibility: "members",
      status: "open"
    }),
    setupId
  );
  const team = await serving.createTeam(
    { clientRequestId: randomUUID(), name: named, description: "", status: "active" },
    setupId
  );
  const role = await serving.createRole(
    { clientRequestId: randomUUID(), teamId: team.id, name: named, description: "", status: "active" },
    setupId
  );

  const groupIds = db
    .select({ id: ministryGroups.id })
    .from(ministryGroups)
    .where(eq(ministryGroups.name, named));
  const courseIds = db
    .select({ id: courses.id })
    .from(courses)
    .where(eq(courses.title, named));
  const teamIds = db
    .select({ id: servingTeams.id })
    .from(servingTeams)
    .where(eq(servingTeams.name, named));

  return {
    db,
    named,
    adminId,
    setupId,
    members,
    groups,
    courses: coursesService,
    serving,
    user,
    createGroup,
    groupId: group.id,
    courseId: course.id,
    teamId: team.id,
    roleId: role.id,
    async join(groupId = group.id) {
      const { application } = await groups.applyToGroup(groupId, user, {});
      await groups.reviewApplication(
        groupId,
        application.id,
        { status: "approved" },
        setupId
      );
      return application.id;
    },
    assign: (day = 1) =>
      serving.createAssignment(
        {
          clientRequestId: randomUUID(),
          teamId: team.id,
          roleId: role.id,
          userId: user.id,
          title: "Synthetic assignment",
          startsAt: `2032-02-0${day}T09:00:00.000Z`,
          endsAt: `2032-02-0${day}T11:00:00.000Z`,
          location: "",
          status: "scheduled",
          note: ""
        },
        setupId
      ),
    fellowshipGroupId: async () =>
      (await members.getById(user.id))!.fellowshipGroupId,
    /** Every ministry row of the fixture, its updatedAt included. */
    async state() {
      return {
        groups: await db
          .select()
          .from(ministryGroups)
          .where(eq(ministryGroups.name, named)),
        applications: await db
          .select()
          .from(groupApplications)
          .where(eq(groupApplications.userId, user.id)),
        memberships: await db
          .select()
          .from(groupMemberships)
          .where(eq(groupMemberships.userId, user.id)),
        profiles: await db
          .select()
          .from(memberProfiles)
          .where(eq(memberProfiles.userId, user.id)),
        materials: await db
          .select()
          .from(groupMaterialAssignments)
          .where(inArray(groupMaterialAssignments.groupId, groupIds)),
        attendance: await db
          .select()
          .from(groupAttendanceRecords)
          .where(eq(groupAttendanceRecords.memberUserId, user.id)),
        courses: await db
          .select()
          .from(courses)
          .where(eq(courses.title, named)),
        lessons: await db
          .select()
          .from(courseLessons)
          .where(inArray(courseLessons.courseId, courseIds)),
        enrollments: await db
          .select()
          .from(courseEnrollments)
          .where(eq(courseEnrollments.userId, user.id)),
        teams: await db
          .select()
          .from(servingTeams)
          .where(eq(servingTeams.name, named)),
        roles: await db
          .select()
          .from(servingRoles)
          .where(eq(servingRoles.name, named)),
        assignments: await db
          .select()
          .from(servingAssignments)
          .where(eq(servingAssignments.userId, user.id)),
        availability: await db
          .select()
          .from(servingAvailabilityRecords)
          .where(eq(servingAvailabilityRecords.userId, user.id)),
        checkIns: await db
          .select()
          .from(servingCheckIns)
          .where(eq(servingCheckIns.userId, user.id))
      };
    },
    auditRows: (actorUserId: string) =>
      db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.actorUserId, actorUserId)),
    async cleanUp() {
      await db
        .delete(auditLogs)
        .where(inArray(auditLogs.actorUserId, [adminId, setupId, user.id]));
      await db
        .delete(servingAssignments)
        .where(eq(servingAssignments.userId, user.id));
      await db
        .delete(servingAvailabilityRecords)
        .where(eq(servingAvailabilityRecords.userId, user.id));
      await db.delete(servingTeams).where(inArray(servingTeams.id, teamIds));
      await db.delete(courses).where(eq(courses.title, named));
      await db.delete(ministryGroups).where(eq(ministryGroups.name, named));
      await db.delete(users).where(eq(users.id, user.id));
      await close();
    }
  };
}

/** Starts the writes while another transaction holds the lock they need. */
export async function settleWhileRowLocked(
  { db }: Pick<MinistryFixture, "db">,
  lock: ReturnType<typeof sql>,
  writes: (() => Promise<unknown>)[]
) {
  let started!: Promise<PromiseSettledResult<unknown>[]>;
  await db.transaction(async (transaction) => {
    await transaction.execute(lock);
    started = Promise.allSettled(writes.map((write) => write()));
    await new Promise((resolve) => setTimeout(resolve, 300));
  });
  return started;
}
