import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import { PostgresPrayerRepository } from "../src/modules/prayer/postgres-prayer.repository.js";
import { PrayerService } from "../src/modules/prayer/prayer.service.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { prayerRequests } from "../src/shared/db/schema/prayer.js";
import { seedFeatureSwitches } from "./feature_switch_support.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

/**
 * The same prayer submission sent twice at once makes one request and one
 * audit row: the second waits on the first's lock on the submission id and
 * then finds its request. The id is unique per member, and once among
 * guests.
 */
describeIfDatabase("prayer request submission ids in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    { submitter: "a guest", authorUserId: null },
    { submitter: "a member", authorUserId: randomUUID() }
  ])(
    "makes one request for $submitter's submission sent twice at once",
    async ({ authorUserId }) => {
      const db = createDbFromConnectionString(testDatabaseUrl!);
      const service = new PrayerService(
        new PostgresPrayerRepository(db),
        seedFeatureSwitches()
      );
      const title = `Concurrent prayer ${randomUUID()}`;
      const input = {
        clientRequestId: randomUUID(),
        title,
        body: "Synthetic prayer text sent twice at once.",
        visibility: "private" as const,
        submitterName: "Synthetic Submitter"
      };
      const rows = () =>
        db.select().from(prayerRequests).where(eq(prayerRequests.title, title));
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
        const first = service.create(input, authorUserId);
        await new Promise((resolve) => setTimeout(resolve, 50));
        const second = service.create(input, authorUserId);
        releaseFirst();
        const [left, right] = await Promise.all([first, second]);

        expect(right).toEqual(left);
        const stored = await rows();
        expect(stored.map((row) => row.id)).toEqual([left.id]);
        const audits = await db
          .select()
          .from(auditLogs)
          .where(
            and(
              eq(auditLogs.action, "prayer_request.create"),
              eq(auditLogs.resourceId, left.id)
            )
          );
        expect(audits).toHaveLength(1);

        await expect(
          service.create({ ...input, body: "Other text." }, authorUserId)
        ).rejects.toMatchObject({ code: "idempotency_conflict", statusCode: 409 });
        expect(await rows()).toHaveLength(1);
      } finally {
        const ids = (await rows()).map((row) => row.id);
        if (ids.length > 0) {
          await db.delete(auditLogs).where(inArray(auditLogs.resourceId, ids));
        }
        await db.delete(prayerRequests).where(eq(prayerRequests.title, title));
      }
    }
  );

  it("refuses a second guest row with one id, but not another member's", async () => {
    const db = createDbFromConnectionString(testDatabaseUrl!);
    const title = `Unique prayer ${randomUUID()}`;
    const clientRequestId = randomUUID();
    const row = (authorUserId: string | null) => ({
      authorUserId,
      title,
      body: "Synthetic prayer text.",
      clientRequestId,
      clientRequestHash: "synthetic-hash"
    });

    try {
      await db.insert(prayerRequests).values(row(null));
      await expect(db.insert(prayerRequests).values(row(null))).rejects.toThrow();
      await db.insert(prayerRequests).values(row("synthetic-member-a"));
      await expect(
        db.insert(prayerRequests).values(row("synthetic-member-a"))
      ).rejects.toThrow();
      await db.insert(prayerRequests).values(row("synthetic-member-b"));
      const stored = await db
        .select()
        .from(prayerRequests)
        .where(eq(prayerRequests.title, title));
      expect(stored).toHaveLength(3);
    } finally {
      await db.delete(prayerRequests).where(eq(prayerRequests.title, title));
    }
  });
});
