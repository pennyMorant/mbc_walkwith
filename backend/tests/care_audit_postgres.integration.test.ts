import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import {
  careFollowUpAudits,
  careRequestSubmitAudit,
  careRequestUpdateAudit
} from "../src/modules/care/care_audit.js";
import { PostgresCareRepository } from "../src/modules/care/postgres_care.repository.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { clientRequest } from "../src/shared/idempotency/client_request.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { careRequests } from "../src/shared/db/schema/care.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

type Fixture = {
  care: PostgresCareRepository;
  memberId: string;
  adminId: string;
};

const internalNote = "Synthetic internal note kept out of audit rows.";
const followUpNote = "Synthetic follow-up note kept out of audit rows.";
// One submission: the retry after the failed audit sends it again.
const followUpRequest = clientRequest(randomUUID(), { note: followUpNote });

// A retry sends the failed submission again, with its id.
const submission = clientRequest(randomUUID(), { title: "Synthetic" });

function submit({ care, memberId }: Fixture) {
  return care.create(
    {
      userId: memberId,
      memberDisplayName: "Synthetic Care Member",
      memberEmail: "synthetic-care-member@example.com",
      title: "Synthetic care request",
      body: "Synthetic care body kept out of audit rows.",
      privacyLevel: "pastoral_only",
      clientRequest: submission
    },
    careRequestSubmitAudit
  );
}

async function onlyRequestId({ care, memberId }: Fixture) {
  const { items } = await care.listForUser(memberId, { limit: 10 });
  return items[0]!.id;
}

/**
 * A care change and its audit rows commit in one transaction: when the
 * audit insert fails, the change rolls back, and the retry makes it once
 * and audits it once.
 */
const careChanges: {
  change: string;
  actions: string[];
  prepare: (fixture: Fixture) => Promise<unknown>;
  run: (fixture: Fixture) => Promise<unknown>;
  before: unknown;
  after: unknown;
}[] = [
  {
    change: "a member's request",
    actions: ["care.request.submit"],
    prepare: async () => null,
    run: submit,
    before: { requests: [], followUps: 0 },
    after: { requests: ["submitted:1"], followUps: 0 }
  },
  {
    change: "an admin update",
    actions: ["care.request.update"],
    prepare: submit,
    run: async (fixture) =>
      fixture.care.update(
        await onlyRequestId(fixture),
        { status: "assigned", internalNote },
        1,
        (change) => careRequestUpdateAudit(fixture.adminId, change)
      ),
    before: { requests: ["submitted:1"], followUps: 0 },
    after: { requests: ["assigned:2"], followUps: 0 }
  },
  {
    change: "a completed follow-up and its advance",
    actions: ["care.follow_up.create", "care.request.follow_up_advance"],
    prepare: submit,
    run: async (fixture) =>
      fixture.care.createFollowUp(
        {
          careRequestId: await onlyRequestId(fixture),
          authorAdminUserId: null,
          authorName: "Synthetic Admin",
          note: followUpNote,
          status: "completed",
          clientRequest: followUpRequest
        },
        1,
        { expectedStatus: "submitted", nextStatus: "in_progress" },
        (attempt) => careFollowUpAudits(fixture.adminId, attempt)
      ),
    before: { requests: ["submitted:1"], followUps: 0 },
    after: { requests: ["in_progress:2"], followUps: 1 }
  }
];

describeIfDatabase("care audits in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(careChanges)(
    "rolls back $change with its failed audit and audits the retry once",
    async ({ actions, prepare, run, before, after }) => {
      const db = createDbFromConnectionString(testDatabaseUrl!);
      const fixture: Fixture = {
        care: new PostgresCareRepository(db),
        memberId: randomUUID(),
        adminId: randomUUID()
      };
      const actors = [fixture.memberId, fixture.adminId];
      const state = async () => {
        const { items: requests } = await fixture.care.listForUser(
          fixture.memberId,
          { limit: 10 }
        );
        const followUps = requests[0]
          ? await fixture.care.listFollowUps(requests[0].id)
          : [];
        return {
          requests: requests.map(
            (request) => `${request.status}:${request.version}`
          ),
          followUps: followUps.length
        };
      };
      const auditRows = async () =>
        db
          .select({
            action: auditLogs.action,
            beforeJson: auditLogs.beforeJson,
            afterJson: auditLogs.afterJson
          })
          .from(auditLogs)
          .where(inArray(auditLogs.actorUserId, actors));

      try {
        await prepare(fixture);
        const rowsBefore = await auditRows();
        vi.spyOn(
          PostgresAuditRepository.prototype,
          "recordAll"
        ).mockRejectedValueOnce(new Error("audit store unavailable"));
        await expect(run(fixture)).rejects.toThrow("audit store unavailable");
        await expect(state()).resolves.toEqual(before);
        expect(await auditRows()).toHaveLength(rowsBefore.length);

        await run(fixture);
        await expect(state()).resolves.toEqual(after);
        const rows = await auditRows();
        expect(rows.map((row) => row.action).sort()).toEqual(
          [...rowsBefore.map((row) => row.action), ...actions].sort()
        );
        const serialized = JSON.stringify(rows);
        expect(serialized).not.toContain(internalNote);
        expect(serialized).not.toContain(followUpNote);
        expect(serialized).not.toContain("Synthetic care body");
      } finally {
        await db
          .delete(careRequests)
          .where(eq(careRequests.userId, fixture.memberId));
        await db
          .delete(auditLogs)
          .where(inArray(auditLogs.actorUserId, actors));
      }
    }
  );
});
