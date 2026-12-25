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
import { givingFunds, givingTransactions } from "../src/shared/db/schema/giving.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

// A year no other test gives in.
const year = 2094;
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
          givingReconciliationQuerySchema.parse({ year })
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
  });
});
