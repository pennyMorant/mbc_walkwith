import { randomUUID } from "node:crypto";
import {
  courseCreateRequestSchema,
  ministryGroupCreateRequestSchema
} from "@mbc/api-contracts";
import { and, eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import {
  courseCreateAudit,
  courseEnrollmentAudit
} from "../src/modules/courses/course_audit.js";
import { courseCreateRecord } from "../src/modules/courses/course_client_request.js";
import { groupCreateRecord } from "../src/modules/groups/group_client_request.js";
import { PostgresCourseRepository } from "../src/modules/courses/postgres-course.repository.js";
import {
  groupApplicationAudit,
  groupCreateAudit,
  groupMembershipAudit
} from "../src/modules/groups/group_audit.js";
import { PostgresGroupRepository } from "../src/modules/groups/postgres-group.repository.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { courses } from "../src/shared/db/schema/courses.js";
import { ministryGroups } from "../src/shared/db/schema/groups.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

type Fixture = {
  groups: PostgresGroupRepository;
  groupId: string;
  memberId: string;
};

const allowed = () => undefined;

function submit({ groups, groupId, memberId }: Fixture) {
  return groups.submitApplication(
    {
      groupId,
      userId: memberId,
      memberDisplayName: "Synthetic Member",
      memberEmail: "synthetic-member@example.com",
      note: ""
    },
    allowed,
    ({ application, created }) =>
      groupApplicationAudit(
        created ? "group.application.submit" : "group.application.duplicate",
        memberId,
        application
      )
  );
}

async function transition(
  fixture: Fixture,
  status: "approved" | "withdrawn",
  action: "group.application.review" | "group.application.withdraw"
) {
  const { items } = await fixture.groups.listApplications(fixture.groupId, {
    limit: 10
  });
  const application = items[0];
  return fixture.groups.transitionApplication(
    {
      groupId: fixture.groupId,
      applicationId: application!.id,
      status
    },
    allowed,
    (attempt) =>
      groupApplicationAudit(action, fixture.memberId, attempt.application)
  );
}

/**
 * A group change and its audit row commit in one transaction: when the
 * audit insert fails, the change rolls back, and the retry makes it once
 * and audits it once.
 */
const groupChanges: {
  change: string;
  action: string;
  prepare: (fixture: Fixture) => Promise<unknown>;
  run: (fixture: Fixture) => Promise<unknown>;
  before: unknown;
  after: unknown;
}[] = [
  {
    change: "an application",
    action: "group.application.submit",
    prepare: async () => null,
    run: submit,
    before: { applications: [], memberships: [] },
    after: { applications: ["submitted"], memberships: [] }
  },
  {
    change: "a withdrawal",
    action: "group.application.withdraw",
    prepare: submit,
    run: (fixture) =>
      transition(fixture, "withdrawn", "group.application.withdraw"),
    before: { applications: ["submitted"], memberships: [] },
    after: { applications: ["withdrawn"], memberships: [] }
  },
  {
    change: "an approval",
    action: "group.application.review",
    prepare: submit,
    run: (fixture) =>
      transition(fixture, "approved", "group.application.review"),
    before: { applications: ["submitted"], memberships: [] },
    after: { applications: ["approved"], memberships: ["active"] }
  },
  {
    change: "a membership change",
    action: "group.membership.update",
    prepare: async (fixture) => {
      await submit(fixture);
      await transition(fixture, "approved", "group.application.review");
    },
    run: ({ groups, groupId, memberId }) =>
      groups.transitionMembership(
        groupId,
        memberId,
        { status: "inactive" },
        allowed,
        (attempt) => groupMembershipAudit(null, attempt)
      ),
    before: { applications: ["approved"], memberships: ["active"] },
    after: { applications: ["approved"], memberships: ["inactive"] }
  }
];

describeIfDatabase("group audits in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(groupChanges)(
    "rolls back $change with its failed audit and audits the retry once",
    async ({ action, prepare, run, before, after }) => {
      const db = createDbFromConnectionString(testDatabaseUrl!);
      const groups = new PostgresGroupRepository(db);
      const { value: group } = await groups.create(
        groupCreateRecord(
          ministryGroupCreateRequestSchema.parse({
            clientRequestId: randomUUID(),
            name: `Audit atomicity ${randomUUID()}`,
            visibility: "members",
            status: "active"
          })
        ),
        (created) => groupCreateAudit(null, created)
      );
      const fixture: Fixture = {
        groups,
        groupId: group.id,
        memberId: randomUUID()
      };
      const state = async () => ({
        applications: (
          await groups.listApplications(group.id, { limit: 10 })
        ).items.map((application) => application.status),
        memberships: (
          await groups.listMemberships(group.id, { limit: 10 })
        ).items.map((membership) => membership.status)
      });
      // Every audit row of this group's applications and membership.
      const resourceIds = async () => [
        ...(await groups.listApplications(group.id, { limit: 10 })).items.map(
          (application) => application.id
        ),
        `${group.id}:${fixture.memberId}`
      ];
      const auditActions = async () =>
        (
          await db
            .select({ action: auditLogs.action })
            .from(auditLogs)
            .where(
              and(
                eq(auditLogs.action, action),
                inArray(auditLogs.resourceId, await resourceIds())
              )
            )
        ).map((row) => row.action);

      try {
        await prepare(fixture);
        vi.spyOn(
          PostgresAuditRepository.prototype,
          "record"
        ).mockRejectedValueOnce(new Error("audit store unavailable"));
        await expect(run(fixture)).rejects.toThrow("audit store unavailable");
        await expect(state()).resolves.toEqual(before);
        await expect(auditActions()).resolves.toEqual([]);

        await run(fixture);
        await expect(state()).resolves.toEqual(after);
        await expect(auditActions()).resolves.toEqual([action]);
      } finally {
        await db
          .delete(auditLogs)
          .where(
            inArray(auditLogs.resourceId, [group.id, ...(await resourceIds())])
          );
        await db.delete(ministryGroups).where(eq(ministryGroups.id, group.id));
      }
    }
  );
});

describeIfDatabase("course enrollment audit in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rolls back an enrollment with its failed audit and audits the retry once", async () => {
    const db = createDbFromConnectionString(testDatabaseUrl!);
    const repository = new PostgresCourseRepository(db);
    const { value: course } = await repository.create(
      courseCreateRecord(
        courseCreateRequestSchema.parse({
          clientRequestId: randomUUID(),
          title: `Audit atomicity ${randomUUID()}`,
          visibility: "members",
          status: "open"
        })
      ),
      (created) => courseCreateAudit(null, created)
    );
    const memberId = randomUUID();
    const enroll = () =>
      repository.enroll(
        {
          courseId: course.id,
          userId: memberId,
          memberDisplayName: "Synthetic Member",
          memberEmail: "synthetic-member@example.com",
          note: ""
        },
        () => "enrolled",
        ({ enrollment, created }) =>
          courseEnrollmentAudit(
            created ? "course.enrollment.submit" : "course.enrollment.duplicate",
            memberId,
            enrollment
          )
      );
    const statuses = async () =>
      (await repository.listEnrollments(course.id, { limit: 10 })).items.map(
        (enrollment) => enrollment.status
      );
    const auditActions = async () =>
      (
        await db
          .select({ action: auditLogs.action })
          .from(auditLogs)
          .where(eq(auditLogs.actorUserId, memberId))
      ).map((row) => row.action);

    try {
      vi.spyOn(PostgresAuditRepository.prototype, "record").mockRejectedValueOnce(
        new Error("audit store unavailable")
      );
      await expect(enroll()).rejects.toThrow("audit store unavailable");
      await expect(statuses()).resolves.toEqual([]);
      await expect(auditActions()).resolves.toEqual([]);

      await enroll();
      await expect(statuses()).resolves.toEqual(["enrolled"]);
      await expect(auditActions()).resolves.toEqual([
        "course.enrollment.submit"
      ]);
    } finally {
      await db.delete(auditLogs).where(eq(auditLogs.actorUserId, memberId));
      await db.delete(auditLogs).where(eq(auditLogs.resourceId, course.id));
      await db.delete(courses).where(eq(courses.id, course.id));
    }
  });
});
