import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { AnnualStatementService } from "../src/modules/giving/annual_statement.service.js";
import { PostgresGivingRepository } from "../src/modules/giving/postgres-giving.repository.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import {
  annualStatements,
  givingTransactions
} from "../src/shared/db/schema/giving.js";
import { openConnections } from "./client_request_test_helpers.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

// A year no other test gives in.
const statementYear = 2094;

describeIfDatabase("admin annual statement submissions in Postgres", () => {
  it("generates one statement for a repeated or concurrent submission and audits it once", async () => {
    const db = createDbFromConnectionString(testDatabaseUrl!);
    const repository = new PostgresGivingRepository(db);
    const service = new AnnualStatementService(repository, async () => ({
      name: "Example Church",
      address: "",
      taxId: "",
      timeZone: "America/Los_Angeles"
    }));
    const actorId = randomUUID();
    const memberId = `synthetic-member-${randomUUID()}`;
    const submit = (clientRequestId: string, year = statementYear) =>
      service.generate(actorId, year, { clientRequestId, userId: memberId });
    const statementIds = async () =>
      (
        await db
          .select({ id: annualStatements.id })
          .from(annualStatements)
          .where(eq(annualStatements.userId, memberId))
      )
        .map((row) => row.id)
        .sort();
    const generateAudits = async () =>
      (
        await db
          .select({ resourceId: auditLogs.resourceId })
          .from(auditLogs)
          .where(
            and(
              eq(auditLogs.action, "giving.statement.generate"),
              eq(auditLogs.actorUserId, actorId)
            )
          )
      )
        .map((row) => row.resourceId)
        .sort();

    try {
      await repository.createTransaction({
        userId: memberId,
        donorName: "Synthetic Donor",
        donorEmail: null,
        provider: "stripe",
        amountCents: 4200,
        currency: "USD",
        category: "offering",
        status: "succeeded",
        givenAt: new Date(`${statementYear}-03-01T12:00:00.000Z`)
      });

      const repeatedId = randomUUID();
      const first = await submit(repeatedId);
      await expect(submit(repeatedId)).resolves.toEqual(first);

      // Copies of one submission in flight at once: the lock on the id
      // serializes them, and each later one finds the first's statement.
      const concurrentId = randomUUID();
      await openConnections(db, 6);
      const [left, ...others] = await Promise.all(
        Array.from({ length: 6 }, () => submit(concurrentId))
      );
      expect(others).toEqual(others.map(() => left));
      expect(left!.id).not.toBe(first.id);

      await expect(submit(repeatedId, statementYear - 1)).rejects.toMatchObject({
        code: "idempotency_conflict",
        statusCode: 409,
        evidence: { statementId: first.id }
      });
      await expect(statementIds()).resolves.toEqual(
        [first.id, left!.id].sort()
      );
      await expect(generateAudits()).resolves.toEqual(
        [first.id, left!.id].sort()
      );
    } finally {
      await db.delete(auditLogs).where(eq(auditLogs.actorUserId, actorId));
      await db
        .delete(annualStatements)
        .where(eq(annualStatements.userId, memberId));
      await db
        .delete(givingTransactions)
        .where(eq(givingTransactions.userId, memberId));
    }
  });
});
