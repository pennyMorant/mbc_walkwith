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

type Fixture = {
  service: PrayerService;
  title: string;
  // The request the change is made to, when it exists beforehand.
  requestId: string | null;
};

const body = "Synthetic prayer text that no audit row may hold.";

function create(
  service: PrayerService,
  title: string,
  clientRequestId = randomUUID()
) {
  return service.create(
    {
      clientRequestId,
      title,
      body,
      visibility: "private",
      submitterName: "Synthetic Member"
    },
    null
  );
}

// The retry of a new request sends the failed submission again, with its id.
const retriedSubmissionId = randomUUID();

/**
 * A prayer change and its audit row commit in one transaction: when the
 * audit insert fails, the change rolls back, and the retry makes it once
 * and audits it once.
 */
const prayerChanges: {
  change: string;
  action: string;
  existsBefore: boolean;
  run: (fixture: Fixture) => Promise<unknown>;
  before: string[];
  after: string[];
}[] = [
  {
    change: "a new request",
    action: "prayer_request.create",
    existsBefore: false,
    run: ({ service, title }) => create(service, title, retriedSubmissionId),
    before: [],
    after: ["pending/private"]
  },
  {
    change: "a moderation",
    action: "prayer_request.moderate",
    existsBefore: true,
    run: ({ service, requestId }) =>
      service.moderate(requestId!, { visibility: "members" }, null),
    before: ["pending/private"],
    after: ["pending/members"]
  },
  {
    change: "an approval",
    action: "prayer_request.approve",
    existsBefore: true,
    run: ({ service, requestId }) =>
      service.approve(requestId!, { notifyApp: true }, null),
    before: ["pending/private"],
    after: ["approved/private"]
  },
  {
    change: "a hide",
    action: "prayer_request.hide",
    existsBefore: true,
    run: ({ service, requestId }) =>
      service.hide(requestId!, "Synthetic moderation note.", null),
    before: ["pending/private"],
    after: ["hidden/private"]
  },
  {
    change: "an archive",
    action: "prayer_request.archive",
    existsBefore: true,
    run: ({ service, requestId }) => service.archive(requestId!, null),
    before: ["pending/private"],
    after: ["archived/private"]
  },
  {
    change: "a delete",
    action: "prayer_request.delete",
    existsBefore: true,
    run: ({ service, requestId }) => service.delete(requestId!, null),
    before: ["pending/private"],
    after: []
  }
];

describeIfDatabase("prayer audits in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(prayerChanges)(
    "rolls back $change with its failed audit and audits the retry once",
    async ({ action, existsBefore, run, before, after }) => {
      const db = createDbFromConnectionString(testDatabaseUrl!);
      const service = new PrayerService(
        new PostgresPrayerRepository(db),
        seedFeatureSwitches()
      );
      const title = `Audit atomicity ${randomUUID()}`;
      const fixture: Fixture = { service, title, requestId: null };
      const requests = () =>
        db
          .select()
          .from(prayerRequests)
          .where(eq(prayerRequests.title, title));
      const state = async () =>
        (await requests()).map((row) => `${row.status}/${row.visibility}`);
      // A delete leaves no request to find its audit rows by.
      const resourceIds = async () => [
        ...new Set([
          ...(await requests()).map((row) => row.id),
          ...(fixture.requestId ? [fixture.requestId] : [])
        ])
      ];
      const auditRows = async () => {
        const ids = await resourceIds();
        return ids.length === 0
          ? []
          : db
              .select()
              .from(auditLogs)
              .where(
                and(
                  eq(auditLogs.action, action),
                  inArray(auditLogs.resourceId, ids)
                )
              );
      };

      try {
        if (existsBefore) {
          fixture.requestId = (await create(service, title)).id;
        }
        vi.spyOn(
          PostgresAuditRepository.prototype,
          "record"
        ).mockRejectedValueOnce(new Error("audit store unavailable"));
        await expect(run(fixture)).rejects.toThrow("audit store unavailable");
        await expect(state()).resolves.toEqual(before);
        await expect(auditRows()).resolves.toEqual([]);

        await run(fixture);
        await expect(state()).resolves.toEqual(after);
        const rows = await auditRows();
        expect(rows.map((row) => row.action)).toEqual([action]);
        expect(JSON.stringify(rows)).not.toContain(body);
        expect(JSON.stringify(rows)).not.toContain(title);
      } finally {
        const ids = await resourceIds();
        if (ids.length > 0) {
          await db.delete(auditLogs).where(inArray(auditLogs.resourceId, ids));
        }
        await db.delete(prayerRequests).where(eq(prayerRequests.title, title));
      }
    }
  );
});
