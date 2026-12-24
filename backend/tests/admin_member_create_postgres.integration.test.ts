import { memberCreateRequestSchema } from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { MemberService } from "../src/modules/members/member.service.js";
import { PostgresMemberRepository } from "../src/modules/members/postgres-member.repository.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { users } from "../src/shared/db/schema/members.js";
import { openConnections } from "./client_request_test_helpers.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

describeIfDatabase("admin member create submissions in Postgres", () => {
  it("creates one member for a repeated or concurrent submission and audits it once", async () => {
    const db = createDbFromConnectionString(testDatabaseUrl!);
    const service = new MemberService(new PostgresMemberRepository(db));
    const adminId = randomUUID();
    const suffix = randomUUID();
    const emails = [`repeat-${suffix}@example.com`, `parallel-${suffix}@example.com`];
    const submit = (clientRequestId: string, email: string, displayName = "Synthetic Keyed Member") =>
      service.createForAdmin(
        memberCreateRequestSchema.parse({ clientRequestId, email, displayName }),
        adminId
      );
    const createAudits = () =>
      db
        .select({ resourceId: auditLogs.resourceId })
        .from(auditLogs)
        .where(
          and(
            eq(auditLogs.action, "member.create"),
            eq(auditLogs.actorUserId, adminId)
          )
        );

    try {
      const repeatedId = randomUUID();
      const first = await submit(repeatedId, emails[0]!);
      await expect(submit(repeatedId, emails[0]!)).resolves.toEqual(first);

      // Copies of one submission in flight at once: the lock on the id
      // serializes them, and each later one finds the first's member
      // instead of failing on its email.
      const concurrentId = randomUUID();
      await openConnections(db, 6);
      const [left, ...others] = await Promise.all(
        Array.from({ length: 6 }, () => submit(concurrentId, emails[1]!))
      );
      expect(others).toEqual(others.map(() => left));
      expect(left!.id).not.toBe(first.id);

      await expect(
        submit(repeatedId, emails[0]!, "Another Name")
      ).rejects.toMatchObject({
        code: "idempotency_conflict",
        statusCode: 409,
        evidence: { memberId: first.id }
      });
      const rows = await db
        .select({ id: users.id, displayName: users.displayName })
        .from(users)
        .where(inArray(users.email, emails));
      expect(rows.map((row) => row.id).sort()).toEqual(
        [first.id, left!.id].sort()
      );
      expect(rows.map((row) => row.displayName)).toEqual([
        "Synthetic Keyed Member",
        "Synthetic Keyed Member"
      ]);
      const audits = await createAudits();
      expect(audits.map((row) => row.resourceId).sort()).toEqual(
        [first.id, left!.id].sort()
      );
    } finally {
      await db.delete(auditLogs).where(eq(auditLogs.actorUserId, adminId));
      await db.delete(users).where(inArray(users.email, emails));
    }
  });
});
