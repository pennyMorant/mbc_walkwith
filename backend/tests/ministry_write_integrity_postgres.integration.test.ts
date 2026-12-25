import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import { PostgresMemberRepository } from "../src/modules/members/postgres-member.repository.js";
import {
  groupMaterialAssignments,
  groupMemberships,
  ministryGroups
} from "../src/shared/db/schema/groups.js";
import { servingTeams } from "../src/shared/db/schema/serving.js";
import {
  ministryFixture,
  settleWhileRowLocked,
  type MinistryFixture
} from "./ministry_postgres_fixture.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

describeIfDatabase("ministry write integrity in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    [
      "the audit",
      () =>
        vi
          .spyOn(PostgresAuditRepository.prototype, "record")
          .mockRejectedValueOnce(new Error("write failed"))
    ],
    [
      "the profile update",
      () =>
        vi
          .spyOn(PostgresMemberRepository.prototype, "update")
          .mockRejectedValueOnce(new Error("write failed"))
    ]
  ])(
    "approves an application and points the profile at the group together when %s fails",
    async (_, failWrite) => {
      await withFixture(async (fixture) => {
        const { groups, groupId, user, adminId } = fixture;
        const { application } = await groups.applyToGroup(groupId, user, {});
        const approve = () =>
          groups.reviewApplication(
            groupId,
            application.id,
            { status: "approved" },
            adminId
          );
        const unchanged = await fixture.state();
        failWrite();
        await expect(approve()).rejects.toThrow("write failed");
        await expect(fixture.state()).resolves.toEqual(unchanged);
        await expect(fixture.auditRows(adminId)).resolves.toEqual([]);

        await approve();
        await expect(fixture.fellowshipGroupId()).resolves.toBe(groupId);
        expect((await fixture.state()).memberships).toHaveLength(1);
        expect((await fixture.auditRows(adminId)).map((row) => row.action)).toEqual(
          ["group.application.review"]
        );
      });
    }
  );

  it("keeps a membership when the profile update fails", async () => {
    await withFixture(async (fixture) => {
      const { groups, groupId, user, adminId } = fixture;
      await fixture.join();
      const unchanged = await fixture.state();
      const leave = () =>
        groups.updateMembership(groupId, user.id, { status: "inactive" }, adminId);
      vi.spyOn(
        PostgresMemberRepository.prototype,
        "update"
      ).mockRejectedValueOnce(new Error("write failed"));
      await expect(leave()).rejects.toThrow("write failed");
      await expect(fixture.state()).resolves.toEqual(unchanged);

      await leave();
      await expect(fixture.fellowshipGroupId()).resolves.toBeNull();
    });
  });

  it("leaves the profile alone when an old approval is repeated", async () => {
    await withFixture(async (fixture) => {
      const { groups, groupId, user, adminId } = fixture;
      const applicationId = await fixture.join();
      await groups.updateMembership(
        groupId,
        user.id,
        { status: "inactive" },
        adminId
      );
      const repeated = await groups.reviewApplication(
        groupId,
        applicationId,
        { status: "approved" },
        adminId
      );
      expect(repeated.changed).toBe(false);
      await expect(fixture.fellowshipGroupId()).resolves.toBeNull();
    });
  });

  it("locks the group before the membership when recording attendance", async () => {
    await withFixture(async (fixture) => {
      const { db, groups, groupId, user, adminId } = fixture;
      await fixture.join();
      // A membership change holds the group and then locks the membership.
      let attendance!: Promise<unknown>;
      await db.transaction(async (transaction) => {
        await transaction.execute(
          sql`select 1 from ${ministryGroups} where id = ${groupId} for update`
        );
        attendance = groups.upsertAttendanceRecord(
          groupId,
          {
            meetingDate: "2032-01-04T18:00:00.000Z",
            memberUserId: user.id,
            status: "present",
            note: ""
          },
          adminId
        );
        attendance.catch(() => undefined);
        await new Promise((resolve) => setTimeout(resolve, 300));
        await transaction.execute(
          sql`select 1 from ${groupMemberships} where group_id = ${groupId} for update`
        );
      });
      await expect(attendance).resolves.toMatchObject({ status: "present" });
    });
  });

  it("keeps both admins' changes to one group material", async () => {
    await withFixture(async (fixture) => {
      const { groups, groupId, adminId } = fixture;
      const { id } = await groups.createMaterialAssignment(
        groupId,
        {
          clientRequestId: randomUUID(),
          materialType: "course",
          materialId: "first-course",
          title: "Synthetic material",
          status: "assigned"
        },
        adminId
      );
      await settleAll(
        fixture,
        sql`select 1 from ${groupMaterialAssignments} where id = ${id} for update`,
        [
          () =>
            groups.updateMaterialAssignment(
              groupId,
              id,
              { status: "completed" },
              adminId
            ),
          () =>
            groups.updateMaterialAssignment(
              groupId,
              id,
              { title: "Renamed material" },
              adminId
            )
        ]
      );
      const [material] = (await fixture.state()).materials;
      expect(material).toMatchObject({
        status: "completed",
        title: "Renamed material"
      });
    });
  });

  it("saves a material's type and id only as a pair it checked", async () => {
    await withFixture(async (fixture) => {
      const { groups, groupId, adminId } = fixture;
      const { id } = await groups.createMaterialAssignment(
        groupId,
        {
          clientRequestId: randomUUID(),
          materialType: "course",
          materialId: "first",
          title: "Synthetic material",
          status: "assigned"
        },
        adminId
      );
      await settleAll(
        fixture,
        sql`select 1 from ${groupMaterialAssignments} where id = ${id} for update`,
        [
          () =>
            groups.updateMaterialAssignment(
              groupId,
              id,
              { materialType: "reading_plan" },
              adminId
            ),
          () =>
            groups.updateMaterialAssignment(
              groupId,
              id,
              { materialId: "second" },
              adminId
            )
        ]
      );
      const [material] = (await fixture.state()).materials;
      expect(["reading_plan:first", "course:second"]).toContain(
        `${material!.materialType}:${material!.materialId}`
      );
    });
  });

  it("keeps both admins' changes to one serving team", async () => {
    await withFixture(async (fixture) => {
      const { serving, teamId, adminId } = fixture;
      await settleAll(
        fixture,
        sql`select 1 from ${servingTeams} where id = ${teamId} for update`,
        [
          () => serving.updateTeam(teamId, { status: "paused" }, adminId),
          () => serving.updateTeam(teamId, { description: "Renamed" }, adminId)
        ]
      );
      const [team] = (await fixture.state()).teams;
      expect(team).toMatchObject({ status: "paused", description: "Renamed" });
    });
  });

  it("answers a role for a missing team and a lesson for a missing course as not found", async () => {
    await withFixture(async (fixture) => {
      const { serving, courses, named, adminId } = fixture;
      const missing = "00000000-0000-4000-8000-000000000000";
      await expect(
        serving.createRole(
          { clientRequestId: randomUUID(), teamId: missing, name: named, description: "", status: "active" },
          adminId
        )
      ).rejects.toMatchObject({ code: "serving_team_not_found" });
      await expect(
        courses.createLesson(
          missing,
          {
            clientRequestId: randomUUID(),
            title: "Synthetic lesson",
            description: "",
            status: "scheduled",
            position: 0
          },
          adminId
        )
      ).rejects.toMatchObject({ code: "course_not_found" });
      await expect(fixture.auditRows(adminId)).resolves.toEqual([]);
    });
  });
});

async function withFixture(run: (fixture: MinistryFixture) => Promise<void>) {
  const fixture = await ministryFixture(testDatabaseUrl!);
  try {
    await run(fixture);
  } finally {
    await fixture.cleanUp();
  }
}

async function settleAll(
  fixture: MinistryFixture,
  lock: ReturnType<typeof sql>,
  writes: (() => Promise<unknown>)[]
) {
  for (const result of await settleWhileRowLocked(fixture, lock, writes)) {
    if (result.status === "rejected") {
      throw result.reason;
    }
  }
}
