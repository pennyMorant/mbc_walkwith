import { randomUUID } from "node:crypto";
import { memberGivingTransactionListQuerySchema } from "@mbc/api-contracts";
import { eq, inArray } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import { PostgresGivingRepository } from "../src/modules/giving/postgres-giving.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { givingTransactions } from "../src/shared/db/schema/giving.js";
import { users } from "../src/shared/db/schema/members.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

describeIfDatabase("a member's gifts from the public site in Postgres", () => {
  it("are the paid ones under the email the member proved to own", async () => {
    const { db, close } = createManagedDb(testDatabaseUrl!);
    const repository = new PostgresGivingRepository(db);
    const email = `gift-${randomUUID()}@example.com`;
    const [member] = await db
      .insert(users)
      .values({ email, displayName: "Synthetic Member" })
      .returning();
    const userId = member!.id;
    const gift = (status: "pending" | "succeeded" | "refunded", owner: string | null) => ({
      userId: owner,
      donorName: "Synthetic Donor",
      donorEmail: email,
      provider: "synthetic",
      amountCents: 1_000,
      category: "general",
      status,
      givenAt: new Date("2093-06-01T12:00:00.000Z")
    });
    const query = memberGivingTransactionListQuerySchema.parse({});
    const statuses = async () =>
      (await repository.listTransactionsForUser(userId, query)).items
        .map((item) => item.status)
        .sort();
    const statementGifts = async () =>
      (
        await repository.listConfirmedTransactionsForStatement({
          year: 2093,
          userId,
          donorName: "",
          donorEmail: null
        })
      ).length;
    try {
      await db.insert(givingTransactions).values([
        gift("pending", null),
        gift("succeeded", null),
        gift("refunded", null),
        // Recorded as another member's, whatever email it has.
        gift("succeeded", randomUUID())
      ]);
      expect(await statuses()).toEqual([]);
      expect(await statementGifts()).toBe(0);

      const prove = (verifiedEmail: string) =>
        db.update(users).set({ verifiedEmail }).where(eq(users.id, userId));
      // An admin changed the email after another one was proved.
      await prove("earlier@example.com");
      expect(await statuses()).toEqual([]);

      await prove(email);
      expect(await statuses()).toEqual(["refunded", "succeeded"]);
      expect(await statementGifts()).toBe(1);
      expect(
        (await repository.summarizeForUser(userId, query)).totalAmountCents
      ).toBe(1_000);
    } finally {
      await db
        .delete(givingTransactions)
        .where(inArray(givingTransactions.donorEmail, [email]));
      await db.delete(users).where(eq(users.id, userId));
      await close();
    }
  });
});
