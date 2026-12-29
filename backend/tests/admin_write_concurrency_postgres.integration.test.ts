import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { PostgresPrayerRepository } from "../src/modules/prayer/postgres-prayer.repository.js";
import { PrayerService } from "../src/modules/prayer/prayer.service.js";
import { PostgresServingRepository } from "../src/modules/serving/postgres-serving.repository.js";
import { ServingService } from "../src/modules/serving/serving.service.js";
import { InMemoryMemberRepository } from "../src/modules/members/in-memory-member.repository.js";
import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { prayerRequests } from "../src/shared/db/schema/prayer.js";
import {
  servingAssignments,
  servingAvailabilityRecords,
  servingTeams
} from "../src/shared/db/schema/serving.js";
import { seedFeatureSwitches } from "./feature_switch_support.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;
type TestDb = ReturnType<typeof createDbFromConnectionString>;

/**
 * Two admins (or a member and an admin) writing at once: the second waits
 * for the first's lock, then decides from what the first committed. It must
 * not fail because its transaction began before the first committed.
 */
describeIfDatabase("concurrent admin writes in Postgres", () => {
  it("applies both admins' moderation of one prayer request", async () => {
    const db = createDbFromConnectionString(testDatabaseUrl!);
    const service = new PrayerService(
      new PostgresPrayerRepository(db),
      seedFeatureSwitches()
    );
    const { id } = await service.create(
      {
        clientRequestId: randomUUID(),
        title: `Concurrent ${randomUUID()}`,
        body: "Synthetic prayer text.",
        visibility: "private",
        submitterName: "Synthetic Member"
      },
      null
    );

    try {
      await whileLocked(
        db,
        sql`select id from ${prayerRequests} where id = ${id} for update`,
        [
          () => service.moderate(id, { visibility: "members" }, null),
          () => service.moderate(id, { moderationNote: "Reviewed." }, null)
        ]
      );
      const [row] = await db
        .select()
        .from(prayerRequests)
        .where(eq(prayerRequests.id, id));
      expect(row).toMatchObject({
        visibility: "members",
        moderationNote: "Reviewed."
      });
    } finally {
      await db.delete(auditLogs).where(eq(auditLogs.resourceId, id));
      await db.delete(prayerRequests).where(eq(prayerRequests.id, id));
    }
  });

  it("refuses the second of two overlapping assignments as a conflict", async () => {
    const { db, service, assignment, cleanUp, userId, actorId } =
      await servingFixture();
    try {
      const results = await whileUserLocked(db, "assignment", userId, [
        () => service.createAssignment(assignment(), actorId),
        () => service.createAssignment(assignment(), actorId)
      ]);
      expectOneConflict(results, "serving_assignment_conflict");
    } finally {
      await cleanUp();
    }
  });

  it("refuses the second of two changes that move assignments together", async () => {
    const { db, service, assignment, cleanUp, userId, actorId } =
      await servingFixture();
    try {
      const first = await service.createAssignment(assignment(1), actorId);
      const second = await service.createAssignment(assignment(2), actorId);
      const target = assignment(3);
      const moved = { startsAt: target.startsAt, endsAt: target.endsAt };
      const results = await whileUserLocked(db, "assignment", userId, [
        () => service.updateAssignment(first.id, moved, actorId),
        () => service.updateAssignment(second.id, moved, actorId)
      ]);
      expectOneConflict(results, "serving_assignment_conflict");
    } finally {
      await cleanUp();
    }
  });

  it("refuses the second of two overlapping availability records as a conflict", async () => {
    const { db, service, cleanUp, userId, actorId } = await servingFixture();
    const input = () => ({
      clientRequestId: randomUUID(),
      startsAt: "2031-01-05T09:00:00.000Z",
      endsAt: "2031-01-05T11:00:00.000Z",
      status: "available" as const,
      note: ""
    });
    try {
      const results = await whileUserLocked(db, "availability", userId, [
        () => service.createAvailability(userId, input(), actorId),
        () => service.createAvailability(userId, input(), actorId)
      ]);
      expectOneConflict(results, "serving_availability_conflict");
    } finally {
      await cleanUp();
    }
  });
});

function expectOneConflict(
  results: PromiseSettledResult<unknown>[],
  code: string
) {
  const refused = results.filter((result) => result.status === "rejected");
  expect(refused).toHaveLength(1);
  expect(refused[0]!.reason).toMatchObject({ code, statusCode: 409 });
}

function whileUserLocked(
  db: TestDb,
  scope: "assignment" | "availability",
  userId: string,
  writes: (() => Promise<unknown>)[]
) {
  return settleWhileLocked(
    db,
    sql`select pg_advisory_xact_lock(hashtext(${`serving:${scope}:${userId}`}))`,
    writes
  );
}

async function whileLocked(
  db: TestDb,
  lock: ReturnType<typeof sql>,
  writes: (() => Promise<unknown>)[]
) {
  for (const result of await settleWhileLocked(db, lock, writes)) {
    if (result.status === "rejected") {
      throw result.reason;
    }
  }
}

/** Starts the writes while another transaction holds the lock they need. */
async function settleWhileLocked(
  db: TestDb,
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

async function servingFixture() {
  const db = createDbFromConnectionString(testDatabaseUrl!);
  const members = new InMemoryMemberRepository(new InMemoryAuditRepository());
  const service = new ServingService(new PostgresServingRepository(db), members);
  const userId = (await members.list({ limit: 1 })).items[0]!.id;
  const actorId = randomUUID();
  const team = await service.createTeam({
    clientRequestId: randomUUID(),
    name: `Concurrent team ${randomUUID()}`,
    description: "",
    status: "active"
  }, actorId);
  const role = await service.createRole({
    clientRequestId: randomUUID(),
    teamId: team.id,
    name: "Concurrent role",
    description: "",
    status: "active"
  }, actorId);
  return {
    db,
    service,
    userId,
    actorId,
    assignment: (day = 1) => ({
      clientRequestId: randomUUID(),
      teamId: team.id,
      roleId: role.id,
      userId,
      memberDisplayName: "Concurrent Member",
      memberEmail: "concurrent@example.com",
      title: "Concurrent assignment",
      startsAt: `2031-02-0${day}T09:00:00.000Z`,
      endsAt: `2031-02-0${day}T11:00:00.000Z`,
      location: "",
      status: "scheduled" as const,
      note: ""
    }),
    cleanUp: async () => {
      await db.delete(auditLogs).where(eq(auditLogs.actorUserId, actorId));
      await db
        .delete(servingAssignments)
        .where(inArray(servingAssignments.teamId, [team.id]));
      await db
        .delete(servingAvailabilityRecords)
        .where(eq(servingAvailabilityRecords.userId, userId));
      await db.delete(servingTeams).where(eq(servingTeams.id, team.id));
    }
  };
}
