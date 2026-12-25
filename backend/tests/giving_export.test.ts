import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import type { GivingRepository } from "../src/modules/giving/giving.repository.js";
import { GivingService } from "../src/modules/giving/giving.service.js";
import { InMemoryGivingRepository } from "../src/modules/giving/in-memory-giving.repository.js";
import { PostgresGivingRepository } from "../src/modules/giving/postgres-giving.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { givingTransactions } from "../src/shared/db/schema/giving.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;
const execFileAsync = promisify(execFile);
const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// More than the 200 rows a list page can hold: the export stopped there and
// did not say so.
const giftCount = 230;

async function expectEveryGiftExported(
  repository: GivingRepository,
  category: string
) {
  const ids: string[] = [];
  for (let index = 0; index < giftCount; index += 1) {
    const gift = await repository.createTransaction({
      userId: null,
      donorName: "Synthetic Donor",
      donorEmail: null,
      provider: "manual",
      amountCents: 1000 + index,
      currency: "USD",
      category,
      status: index === 0 ? "pending" : "succeeded",
      givenAt: new Date(Date.UTC(2031, 0, 1) + index * 1000)
    });
    ids.unshift(gift.id);
  }

  const service = new GivingService(repository, {} as never);
  const exportedIds = async (query: { status?: "succeeded" }) =>
    (await service.exportTransactionsCsv({ category, ...query }))
      .split("\n")
      .slice(1)
      .map((line) => line.split(",")[0]!.replaceAll('"', ""));

  expect(await exportedIds({})).toEqual(ids);
  expect(await exportedIds({ status: "succeeded" })).toEqual(ids.slice(0, -1));
}

describe("giving export", () => {
  it("holds every matching gift, newest first", async () => {
    await expectEveryGiftExported(
      new InMemoryGivingRepository(new InMemoryAuditRepository()),
      `t-${randomUUID()}`
    );
  });
});

describeIfDatabase("giving export in Postgres", () => {
  const managed = testDatabaseUrl ? createManagedDb(testDatabaseUrl) : null;

  beforeAll(async () => {
    await execFileAsync("bun", ["run", "db:migrate"], {
      cwd: backendRoot,
      env: { ...process.env, DATABASE_URL: testDatabaseUrl! }
    });
  });

  afterAll(async () => {
    await managed?.close();
  });

  it("holds every matching gift, newest first", async () => {
    const db = managed!.db;
    const category = `t-${randomUUID()}`;
    try {
      await expectEveryGiftExported(new PostgresGivingRepository(db), category);
    } finally {
      await db
        .delete(givingTransactions)
        .where(eq(givingTransactions.category, category));
    }
  });
});
