import { randomUUID } from "node:crypto";
import { careFollowUpCreateRequestSchema } from "@mbc/api-contracts";
import { eq, inArray } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { careRequestSubmitAudit } from "../src/modules/care/care_audit.js";
import { CareService } from "../src/modules/care/care.service.js";
import { PostgresCareRepository } from "../src/modules/care/postgres_care.repository.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { adminUsers } from "../src/shared/db/schema/admin.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { careFollowUps, careRequests } from "../src/shared/db/schema/care.js";
import { clientRequest } from "../src/shared/idempotency/client_request.js";
import { openConnections } from "./client_request_test_helpers.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

const noAdminDirectory = {
  listActiveUsersWithPermission: async () => [],
  findActiveUserWithPermission: async () => null
};

describeIfDatabase("admin care follow-up submissions in Postgres", () => {
  it("adds one follow-up for a repeated or concurrent submission and audits it once", async () => {
    const db = createDbFromConnectionString(testDatabaseUrl!);
    const repository = new PostgresCareRepository(db);
    const service = new CareService(
      repository,
      noAdminDirectory,
      async () => new Date("2026-07-14T07:00:00.000Z")
    );
    const memberId = randomUUID();
    const [admin] = await db
      .insert(adminUsers)
      .values({
        email: `care-follow-up-${randomUUID()}@example.com`,
        name: "Synthetic Care Admin",
        role: "owner",
        passwordHash: "not-a-real-hash"
      })
      .returning();
    const actor = { id: admin!.id, name: admin!.name, role: "owner" as const };
    const submitCareRequest = async () =>
      (
        await repository.create(
          {
            userId: memberId,
            memberDisplayName: "Synthetic Care Member",
            memberEmail: "care-member@example.com",
            title: "Synthetic care request",
            body: "Please call me.",
            privacyLevel: "pastoral_only",
            clientRequest: clientRequest(randomUUID(), {})
          },
          careRequestSubmitAudit
        )
      ).value.id;
    const submit = (careRequestId: string, clientRequestId: string, note = "Called the member.") =>
      service.createFollowUpForAdmin(
        careRequestId,
        actor,
        careFollowUpCreateRequestSchema.parse({ clientRequestId, note })
      );

    try {
      const repeatedRequestId = await submitCareRequest();
      const repeatedId = randomUUID();
      const first = await submit(repeatedRequestId, repeatedId);
      // The first completed follow-up advanced the request's version; the
      // retry finds it before the version is checked.
      await expect(submit(repeatedRequestId, repeatedId)).resolves.toEqual(first);

      // Copies of one submission in flight at once: the care request's row
      // lock serializes them, and each later one finds the first's
      // follow-up instead of failing on the version the first advanced.
      const concurrentRequestId = await submitCareRequest();
      const concurrentId = randomUUID();
      await openConnections(db, 6);
      const [left, ...others] = await Promise.all(
        Array.from({ length: 6 }, () => submit(concurrentRequestId, concurrentId))
      );
      expect(others).toEqual(others.map(() => left));

      await expect(
        submit(repeatedRequestId, repeatedId, "Another note.")
      ).rejects.toMatchObject({
        code: "idempotency_conflict",
        statusCode: 409,
        evidence: { careRequestId: repeatedRequestId, followUpId: first.id }
      });
      const rows = await db
        .select({ id: careFollowUps.id })
        .from(careFollowUps)
        .where(
          inArray(careFollowUps.careRequestId, [
            repeatedRequestId,
            concurrentRequestId
          ])
        );
      expect(rows.map((row) => row.id).sort()).toEqual(
        [first.id, left!.id].sort()
      );
      const created = await db
        .select({ resourceId: auditLogs.resourceId })
        .from(auditLogs)
        .where(eq(auditLogs.actorUserId, actor.id));
      expect(
        created
          .map((row) => row.resourceId)
          .filter((id) => id === first.id || id === left!.id)
          .sort()
      ).toEqual([first.id, left!.id].sort());
      const [advanced] = await db
        .select({ version: careRequests.version })
        .from(careRequests)
        .where(eq(careRequests.id, concurrentRequestId));
      expect(advanced?.version).toBe(2);
    } finally {
      await db.delete(auditLogs).where(eq(auditLogs.actorUserId, actor.id));
      await db.delete(auditLogs).where(eq(auditLogs.actorUserId, memberId));
      await db.delete(careRequests).where(eq(careRequests.userId, memberId));
      await db.delete(adminUsers).where(eq(adminUsers.id, actor.id));
    }
  });
});
