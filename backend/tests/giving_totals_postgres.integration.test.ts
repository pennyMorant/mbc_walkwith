import { randomUUID } from "node:crypto";
import {
  givingReconciliationQuerySchema,
  givingTransactionListQuerySchema,
  memberGivingTransactionListQuerySchema
} from "@mbc/api-contracts";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { PostgresGivingRepository } from "../src/modules/giving/postgres-giving.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import {
  annualStatements,
  givingFunds,
  givingTransactions
} from "../src/shared/db/schema/giving.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

// A year no other test gives in.
const year = 2092;
const gifts = 10_001;

describeIfDatabase("giving totals in Postgres", () => {
  it("count every gift, however many there are", async () => {
    const { db, close } = createManagedDb(testDatabaseUrl!);
    const repository = new PostgresGivingRepository(db);
    const memberId = randomUUID();
    const [fund] = await db
      .insert(givingFunds)
      .values({ code: `totals-${memberId}`, name: "Synthetic Totals Fund" })
      .returning();
    try {
      expect(await repository.getFundById(fund!.id)).toMatchObject({
        totalAmountCents: 0,
        transactionCount: 0
      });
      const gift = {
        userId: memberId,
        donorName: "Synthetic Donor",
        donorEmail: "donor@example.com",
        provider: "synthetic",
        amountCents: 250,
        category: "general",
        fundId: fund!.id,
        status: "succeeded" as const,
        givenAt: new Date(`${year}-06-01T12:00:00.000Z`)
      };
      for (let left = gifts; left > 0; left -= 2_000) {
        await db
          .insert(givingTransactions)
          .values(Array.from({ length: Math.min(left, 2_000) }, () => gift));
      }
      const totals = { totalAmountCents: gifts * 250, transactionCount: gifts };
      expect(await repository.getFundById(fund!.id)).toMatchObject(totals);
      const [all, member, reconciliation] = [
        await repository.summarize(
          givingTransactionListQuerySchema.parse({ year })
        ),
        await repository.summarizeForUser(
          memberId,
          memberGivingTransactionListQuerySchema.parse({ year })
        ),
        await repository.summarizeReconciliation(
          { ...givingReconciliationQuerySchema.parse({}), year }
        )
      ];
      expect(all).toMatchObject(totals);
      expect(member).toMatchObject(totals);
      expect(reconciliation).toMatchObject({
        grossAmountCents: totals.totalAmountCents,
        transactionCount: gifts
      });
    } finally {
      await db.delete(givingTransactions).where(eq(givingTransactions.fundId, fund!.id));
      await db.delete(givingFunds).where(eq(givingFunds.id, fund!.id));
      await close();
    }
    // Ten thousand rows take their time on a busy machine.
  }, 30_000);

  it("count what the church kept, by its own calendar year", async () => {
    const { db, close } = createManagedDb(testDatabaseUrl!);
    const repository = new PostgresGivingRepository(db);
    const userId = randomUUID();
    const [fund] = await db
      .insert(givingFunds)
      .values({ code: `kept-${userId}`, name: "Synthetic Kept Fund" })
      .returning();
    const gift = {
      userId,
      donorName: "Synthetic Donor",
      donorEmail: "kept@example.com",
      provider: "synthetic",
      amountCents: 5000,
      category: "general",
      fundId: fund!.id,
      status: "succeeded" as const,
      givenAt: new Date("2096-06-01T12:00:00.000Z")
    };
    const lost = { ...gift, disputeStatus: "lost" as const };
    try {
      await db.insert(givingTransactions).values([
        { ...gift, refundedAmountCents: 2000 },
        { ...lost, disputedAmountCents: 5000 },
        { ...lost, disputedAmountCents: 1000 },
        { ...gift, disputeStatus: "open", disputedAmountCents: 5000 },
        { ...gift, status: "refunded", refundedAmountCents: 5000 },
        // Still December 31 where the church is, then already January 1.
        { ...gift, givenAt: new Date("2097-01-01T07:59:59.000Z") },
        { ...gift, givenAt: new Date("2097-01-01T08:00:00.000Z") }
      ]);
      const kept = { totalAmountCents: 3000 + 4000 + 5000 + 5000 };
      expect(
        await repository.summarizeForUser(
          userId,
          memberGivingTransactionListQuerySchema.parse({ year: 2096 })
        )
      ).toMatchObject({ ...kept, transactionCount: 4 });
      expect(await repository.getFundById(fund!.id)).toMatchObject({
        totalAmountCents: kept.totalAmountCents + 5000,
        transactionCount: 5
      });
      const statement = {
        year: 2096,
        userId,
        donorName: "Synthetic Donor",
        donorEmail: null
      };
      expect(await repository.sumStatementGifts(statement)).toBe(
        kept.totalAmountCents
      );
      expect(
        await repository.listConfirmedTransactionsForStatement(statement)
      ).toHaveLength(4);
    } finally {
      await db.delete(givingTransactions).where(eq(givingTransactions.fundId, fund!.id));
      await db.delete(givingFunds).where(eq(givingFunds.id, fund!.id));
      await close();
    }
  });

  it("lists a member's newest statement of each year", async () => {
    const { db, close } = createManagedDb(testDatabaseUrl!);
    const repository = new PostgresGivingRepository(db);
    const userId = randomUUID();
    const statement = {
      userId,
      donorName: "Synthetic Donor",
      taxYear: 2096,
      totalAmountCents: 100,
      status: "ready" as const,
      updatedAt: new Date("2097-01-02T00:00:00.000Z")
    };
    try {
      await db.insert(annualStatements).values([
        statement,
        {
          ...statement,
          totalAmountCents: 200,
          updatedAt: new Date("2097-01-03T00:00:00.000Z")
        },
        { ...statement, taxYear: 2095, totalAmountCents: 300 }
      ]);
      const page = await repository.listStatementsForUser(userId, { limit: 20 });
      expect(page.items.map((item) => item.totalAmountCents)).toEqual([200, 300]);
    } finally {
      await db.delete(annualStatements).where(eq(annualStatements.userId, userId));
      await close();
    }
  });
});
