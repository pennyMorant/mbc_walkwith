import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import {
  createManagedDb,
  type DbConnectionErrorLog
} from "../src/shared/db/client.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

describeIfDatabase("database timeouts in Postgres", () => {
  it("cancels a slow statement and keeps the connection usable", async () => {
    const managed = createManagedDb(testDatabaseUrl!, {
      maxConnections: 1,
      statementTimeoutMs: 100
    });
    try {
      await expect(
        managed.db.transaction((transaction) =>
          transaction.execute(sql`select pg_sleep(5)`)
        )
      ).rejects.toMatchObject({ code: "57014" });
      await expect(
        managed.db.transaction((transaction) =>
          transaction.execute(sql`select 1 as answer`)
        )
      ).resolves.toMatchObject({ rows: [{ answer: 1 }] });
    } finally {
      await managed.close();
    }
  });

  it("ends a transaction left idle without ending the process", async () => {
    const errors: DbConnectionErrorLog[] = [];
    const managed = createManagedDb(testDatabaseUrl!, {
      maxConnections: 1,
      idleInTransactionTimeoutMs: 100,
      onConnectionError: (error) => errors.push(error)
    });
    try {
      await expect(
        managed.db.transaction(async (transaction) => {
          await transaction.execute(sql`select 1`);
          await expect.poll(() => errors.length).toBe(1);
          await transaction.execute(sql`select 2`);
        })
      ).rejects.toThrow();
      expect(errors[0]).toMatchObject({ code: "25P03" });
      await managed.db.transaction((transaction) =>
        transaction.execute(sql`select 3`)
      );
    } finally {
      await managed.close();
    }
  });

  it("refuses a query when every connection stays busy", async () => {
    const managed = createManagedDb(testDatabaseUrl!, {
      maxConnections: 1,
      connectionTimeoutMs: 100
    });
    try {
      await managed.db.transaction(async () => {
        await expect(managed.db.execute(sql`select 1`)).rejects.toThrow(
          "timeout exceeded when trying to connect"
        );
      });
    } finally {
      await managed.close();
    }
  });
});
