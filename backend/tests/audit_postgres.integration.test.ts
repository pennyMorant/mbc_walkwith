import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import type { AuditLogInput } from "../src/modules/audit/audit.repository.js";
import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

describeIfDatabase("audit log Postgres pagination", () => {
  it("leaves out what was only looked at when asked for changes", async () => {
    const db = createDbFromConnectionString(testDatabaseUrl!);
    const resourceId = `audit-scope-${randomUUID()}`;
    const actions = ["member.list", "member.view", "member.update", "view.publish"];
    const repository = new PostgresAuditRepository(db);
    try {
      await repository.recordAll(
        actions.map((action) => ({
          actorUserId: null,
          action,
          resourceType: "synthetic_resource",
          resourceId
        }))
      );
      const found = async (scope?: "all" | "changes") =>
        (await repository.list({ resourceId, limit: 10, ...(scope ? { scope } : {}) })).logs
          .map((log) => log.action)
          .sort();
      expect(await found("changes")).toEqual(["member.update", "view.publish"]);
      expect(await found("all")).toEqual([...actions].sort());
      expect(await found()).toEqual([...actions].sort());
    } finally {
      await db.delete(auditLogs).where(eq(auditLogs.resourceId, resourceId));
    }
  });

  // The list cursor carries whole milliseconds. Rows written in one
  // transaction, once stamped with its start time to the microsecond, all
  // sat after a cursor cut to the millisecond and were skipped.
  it("returns every row written in one transaction once, a page at a time", async () => {
    const db = createDbFromConnectionString(testDatabaseUrl!);
    const resourceId = `audit-page-${randomUUID()}`;
    const row = (index: number): AuditLogInput => ({
      actorUserId: null,
      action: "synthetic.page",
      resourceType: "synthetic_resource",
      resourceId,
      afterJson: { index }
    });

    try {
      await db.transaction(async (transaction) => {
        const audit = new PostgresAuditRepository(transaction);
        for (let index = 0; index < 4; index += 1) {
          await audit.record(row(index));
        }
        await audit.recordAll([row(4), row(5), row(6)]);
      });

      const repository = new PostgresAuditRepository(db);
      const seen: string[] = [];
      let cursor: string | null = null;
      do {
        const page = await repository.list({
          resourceId,
          limit: 1,
          ...(cursor ? { cursor } : {})
        });
        seen.push(...page.logs.map((log) => log.id));
        cursor = page.nextCursor;
      } while (cursor && seen.length <= 7);

      expect(seen).toHaveLength(7);
      expect(new Set(seen).size).toBe(7);
    } finally {
      await db.delete(auditLogs).where(eq(auditLogs.resourceId, resourceId));
    }
  });
});
