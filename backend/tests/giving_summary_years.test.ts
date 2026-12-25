import { randomUUID } from "node:crypto";
import {
  givingTransactionListQuerySchema,
  memberGivingTransactionListQuerySchema
} from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import type { GivingRepository } from "../src/modules/giving/giving.repository.js";
import { InMemoryGivingRepository } from "../src/modules/giving/in-memory-giving.repository.js";
import { PostgresGivingRepository } from "../src/modules/giving/postgres-giving.repository.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const repositories: { mode: string; create: () => GivingRepository }[] = [
  {
    mode: "in memory",
    create: () => new InMemoryGivingRepository(new InMemoryAuditRepository())
  }
];
if (testDatabaseUrl) {
  repositories.push({
    mode: "in Postgres",
    create: () =>
      new PostgresGivingRepository(createDbFromConnectionString(testDatabaseUrl))
  });
}

describe.each(repositories)("giving summary years $mode", ({ create }) => {
  it("covers the gifts the list covers, and names a year only when asked for one", async () => {
    const repository = create();
    const userId = randomUUID();
    const donorName = `Synthetic Donor ${userId}`;
    for (const [year, amountCents] of [
      [2020, 3000],
      [2021, 5000]
    ] as const) {
      await repository.createTransaction({
        userId,
        donorName,
        donorEmail: "summary-years@example.com",
        provider: "synthetic",
        providerTransactionId: `summary-years-${year}-${userId}`,
        amountCents,
        currency: "USD",
        category: "offering",
        status: "succeeded",
        givenAt: new Date(`${year}-06-01T12:00:00.000Z`)
      });
    }
    const summaries = (year?: number) =>
      Promise.all([
        repository.summarize(
          givingTransactionListQuerySchema.parse({ query: donorName, year })
        ),
        repository.summarizeForUser(
          userId,
          memberGivingTransactionListQuerySchema.parse({ year })
        )
      ]);

    for (const summary of await summaries()) {
      expect(summary).toMatchObject({
        year: null,
        totalAmountCents: 8000,
        transactionCount: 2
      });
    }
    for (const summary of await summaries(2020)) {
      expect(summary).toMatchObject({
        year: 2020,
        totalAmountCents: 3000,
        transactionCount: 1
      });
    }
  });
});
