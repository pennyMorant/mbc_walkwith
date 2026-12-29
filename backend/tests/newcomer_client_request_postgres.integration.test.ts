import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import { NewcomerService } from "../src/modules/newcomers/newcomer.service.js";
import { PostgresNewcomerRepository } from "../src/modules/newcomers/postgres-newcomer.repository.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { newcomerProfiles } from "../src/shared/db/schema/newcomers.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

function form(displayName: string) {
  return {
    clientRequestId: randomUUID(),
    externalUserId: "ext_synthetic_installation",
    displayName,
    preferredLanguage: "en",
    source: "app",
    interest: "Synthetic interest."
  };
}

/**
 * A guest's newcomer form sent twice at once makes one profile and one
 * audit row: the second waits on the first's lock on the submission id and
 * then finds its profile. A failed audit leaves no profile.
 */
describeIfDatabase("newcomer submission ids in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function fixture(name: string) {
    const db = createDbFromConnectionString(testDatabaseUrl!);
    const service = new NewcomerService(
    new PostgresNewcomerRepository(db),
    { userExists: async () => true },
    async () => new Date("2026-07-14T07:00:00.000Z")
  );
    const rows = () =>
      db
        .select()
        .from(newcomerProfiles)
        .where(eq(newcomerProfiles.displayName, name));
    const audits = async (id: string) =>
      db
        .select()
        .from(auditLogs)
        .where(
          and(
            eq(auditLogs.action, "newcomer.submit"),
            eq(auditLogs.resourceId, id)
          )
        );
    const cleanUp = async () => {
      const ids = (await rows()).map((row) => row.id);
      if (ids.length > 0) {
        await db.delete(auditLogs).where(inArray(auditLogs.resourceId, ids));
      }
      await db
        .delete(newcomerProfiles)
        .where(eq(newcomerProfiles.displayName, name));
    };
    return { service, rows, audits, cleanUp };
  }

  it("makes one profile for a submission sent twice at once", async () => {
    const name = `Concurrent Friend ${randomUUID()}`;
    const { service, rows, audits, cleanUp } = await fixture(name);
    const input = form(name);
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
      const first = service.create(input);
      await new Promise((resolve) => setTimeout(resolve, 50));
      const second = service.create(input);
      releaseFirst();
      const [left, right] = await Promise.all([first, second]);

      expect(right).toEqual(left);
      expect((await rows()).map((row) => row.id)).toEqual([left.id]);
      expect(await audits(left.id)).toHaveLength(1);
      await expect(
        service.create({ ...input, interest: "Other interest." })
      ).rejects.toMatchObject({ code: "idempotency_conflict", statusCode: 409 });
      expect(await rows()).toHaveLength(1);
    } finally {
      await cleanUp();
    }
  });

  it("rolls the profile back with its failed audit and makes the retry once", async () => {
    const name = `Audited Friend ${randomUUID()}`;
    const { service, rows, audits, cleanUp } = await fixture(name);
    const input = form(name);
    vi.spyOn(PostgresAuditRepository.prototype, "record").mockRejectedValueOnce(
      new Error("audit store unavailable")
    );

    try {
      await expect(service.create(input)).rejects.toThrow(
        "audit store unavailable"
      );
      expect(await rows()).toEqual([]);

      const created = await service.create(input);
      expect((await rows()).map((row) => row.id)).toEqual([created.id]);
      expect(await audits(created.id)).toHaveLength(1);
    } finally {
      await cleanUp();
    }
  });
});
