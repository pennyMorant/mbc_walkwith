import { randomUUID } from "node:crypto";
import type { AdminUser } from "@mbc/api-contracts";
import { and, eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import { CareService } from "../src/modules/care/care.service.js";
import { PostgresCareRepository } from "../src/modules/care/postgres_care.repository.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { careRequests } from "../src/shared/db/schema/care.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

const adminDirectory = {
  async listActiveUsersWithPermission(): Promise<AdminUser[]> {
    return [];
  },
  async findActiveUserWithPermission(): Promise<AdminUser | null> {
    return null;
  }
};

/**
 * The same care submission sent twice at once makes one request and one
 * audit row: the second waits on the first's lock on the submission id and
 * then finds its request. The id is unique per member.
 */
describeIfDatabase("care request submission ids in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("makes one request for a member's submission sent twice at once", async () => {
    const db = createDbFromConnectionString(testDatabaseUrl!);
    const service = new CareService(
      new PostgresCareRepository(db),
      adminDirectory,
      async () => new Date("2026-07-14T07:00:00.000Z")
    );
    const member = {
      id: randomUUID(),
      displayName: "Synthetic Care Member",
      email: "synthetic-care-member@example.com"
    };
    const input = {
      clientRequestId: randomUUID(),
      title: "Synthetic care request",
      body: "Synthetic care body sent twice at once.",
      privacyLevel: "pastoral_only" as const
    };
    const rows = () =>
      db.select().from(careRequests).where(eq(careRequests.userId, member.id));
    // The first audit write waits, holding its transaction open, until the
    // second submission has started.
    const record = PostgresAuditRepository.prototype.record;
    let releaseFirst!: () => void;
    const secondStarted = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    vi.spyOn(PostgresAuditRepository.prototype, "record").mockImplementationOnce(
      async function (this: PostgresAuditRepository, row) {
        await secondStarted;
        await new Promise((resolve) => setTimeout(resolve, 100));
        return record.call(this, row);
      }
    );

    try {
      const first = service.createForMember(member, input);
      await new Promise((resolve) => setTimeout(resolve, 50));
      const second = service.createForMember(member, input);
      releaseFirst();
      const [left, right] = await Promise.all([first, second]);

      expect(right).toEqual(left);
      expect((await rows()).map((row) => row.id)).toEqual([left.id]);
      const audits = await db
        .select()
        .from(auditLogs)
        .where(
          and(
            eq(auditLogs.action, "care.request.submit"),
            eq(auditLogs.resourceId, left.id)
          )
        );
      expect(audits).toHaveLength(1);

      await expect(
        service.createForMember(member, { ...input, body: "Other text." })
      ).rejects.toMatchObject({ code: "idempotency_conflict", statusCode: 409 });
      expect(await rows()).toHaveLength(1);
    } finally {
      const ids = (await rows()).map((row) => row.id);
      if (ids.length > 0) {
        await db.delete(auditLogs).where(inArray(auditLogs.resourceId, ids));
      }
      await db.delete(careRequests).where(eq(careRequests.userId, member.id));
    }
  });
});
