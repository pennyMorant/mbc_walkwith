import { randomUUID } from "node:crypto";
import { memberCreateRequestSchema } from "@mbc/api-contracts";
import { and, eq, inArray, or } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import { MemberService } from "../src/modules/members/member.service.js";
import { PostgresMemberRepository } from "../src/modules/members/postgres-member.repository.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { users } from "../src/shared/db/schema/members.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

type Fixture = {
  service: MemberService;
  adminId: string;
  // An existing member the updates change.
  memberId: string;
  // The email an admin create uses, and its submission's id: the retry
  // after the failed audit sends the same submission again.
  newEmail: string;
  createRequestId: string;
};

type MemberState = {
  created: boolean;
  status: string | undefined;
  hasAddress: boolean;
};

/**
 * A member change and its audit row commit in one transaction: when the
 * audit insert fails, the change rolls back, and the retry makes it once
 * and audits it once.
 */
const memberChanges: {
  change: string;
  action: string;
  run: (fixture: Fixture) => Promise<unknown>;
  before: MemberState;
  after: MemberState;
  audited: (fixture: Fixture) => { before: unknown; after: unknown };
}[] = [
  {
    change: "an admin create",
    action: "member.create",
    run: ({ service, adminId, newEmail, createRequestId }) =>
      service.createForAdmin(
        memberCreateRequestSchema.parse({
          clientRequestId: createRequestId,
          email: newEmail,
          displayName: "Synthetic Created Member"
        }),
        adminId
      ),
    before: { created: false, status: "active", hasAddress: false },
    after: { created: true, status: "active", hasAddress: false },
    audited: () => ({
      before: null,
      after: expect.objectContaining({ status: "active", hasEmail: true })
    })
  },
  {
    change: "an admin status change",
    action: "member.update",
    run: ({ service, adminId, memberId }) =>
      service.updateForAdmin(memberId, { status: "inactive" }, adminId),
    before: { created: false, status: "active", hasAddress: false },
    after: { created: false, status: "inactive", hasAddress: false },
    audited: () => ({
      before: expect.objectContaining({ status: "active" }),
      after: expect.objectContaining({ status: "inactive" })
    })
  },
  {
    change: "a self update",
    action: "member.profile.self_update",
    run: ({ service, memberId }) =>
      service.updateSelf(memberId, { address: "9 Synthetic Row" }),
    before: { created: false, status: "active", hasAddress: false },
    after: { created: false, status: "active", hasAddress: true },
    audited: () => ({
      before: expect.objectContaining({ hasAddress: false }),
      after: expect.objectContaining({ hasAddress: true })
    })
  }
];

describeIfDatabase("member audits in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(memberChanges)(
    "rolls back $change with its failed audit and audits the retry once",
    async ({ action, run, before, after, audited }) => {
      const db = createDbFromConnectionString(testDatabaseUrl!);
      const members = new PostgresMemberRepository(db);
      const existing = await members.create(
        memberCreateRequestSchema.omit({ clientRequestId: true }).parse({
          email: `audit-existing-${randomUUID()}@example.com`,
          displayName: "Synthetic Existing Member"
        })
      );
      const fixture: Fixture = {
        service: new MemberService(members),
        adminId: randomUUID(),
        memberId: existing.id,
        newEmail: `audit-created-${randomUUID()}@example.com`,
        createRequestId: randomUUID()
      };
      const state = async (): Promise<MemberState> => {
        const member = await members.getById(existing.id);
        return {
          created: (await members.getByEmail(fixture.newEmail)) !== null,
          status: member?.status,
          hasAddress: Boolean(member?.address)
        };
      };
      // The rows this change's actor wrote or that name the member.
      const auditRows = async () =>
        db
          .select({
            beforeJson: auditLogs.beforeJson,
            afterJson: auditLogs.afterJson
          })
          .from(auditLogs)
          .where(
            and(
              eq(auditLogs.action, action),
              or(
                eq(auditLogs.actorUserId, fixture.adminId),
                eq(auditLogs.resourceId, existing.id)
              )
            )
          );
      const updatedAt = async () =>
        (await members.getById(existing.id))?.updatedAt;

      try {
        const updatedAtBefore = await updatedAt();
        vi.spyOn(
          PostgresAuditRepository.prototype,
          "record"
        ).mockRejectedValueOnce(new Error("audit store unavailable"));
        await expect(run(fixture)).rejects.toThrow("audit store unavailable");
        await expect(state()).resolves.toEqual(before);
        await expect(updatedAt()).resolves.toBe(updatedAtBefore);
        await expect(auditRows()).resolves.toEqual([]);

        await run(fixture);
        await expect(state()).resolves.toEqual(after);
        const { before: beforeJson, after: afterJson } = audited(fixture);
        await expect(auditRows()).resolves.toEqual([
          { beforeJson, afterJson }
        ]);
      } finally {
        await db
          .delete(auditLogs)
          .where(
            or(
              eq(auditLogs.actorUserId, fixture.adminId),
              eq(auditLogs.resourceId, existing.id)
            )
          );
        await db
          .delete(users)
          .where(inArray(users.email, [existing.email, fixture.newEmail]));
      }
    }
  );
});
