import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createManagedDb } from "../src/shared/db/client.js";
import { PostgresRateLimitStore } from "../src/shared/http/postgres_rate_limit_store.js";
import { FixedWindowRateLimiter } from "../src/shared/http/rate-limiter.js";
import { buildTestApp } from "./route_test_harness.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;
const execFileAsync = promisify(execFile);
const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

describeIfDatabase("Postgres shared rate limits", () => {
  // Two pools stand in for two API processes sharing one database.
  const processA = testDatabaseUrl ? createManagedDb(testDatabaseUrl) : null;
  const processB = testDatabaseUrl ? createManagedDb(testDatabaseUrl) : null;

  beforeAll(async () => {
    await execFileAsync("bun", ["run", "db:migrate"], {
      cwd: backendRoot,
      env: { ...process.env, DATABASE_URL: testDatabaseUrl! }
    });
  });

  afterAll(async () => {
    await processA?.close();
    await processB?.close();
  });

  function limiterFor(db: NonNullable<typeof processA>["db"], limit: number) {
    return new FixedWindowRateLimiter({
      namespace: `integration:${randomUUID()}`,
      windowMs: 60_000,
      limit,
      store: new PostgresRateLimitStore(db)
    });
  }

  it("admits exactly the limit across concurrent processes", async () => {
    const namespace = `integration:${randomUUID()}`;
    const options = { namespace, windowMs: 60_000, limit: 5 };
    const limiterA = new FixedWindowRateLimiter({
      ...options,
      store: new PostgresRateLimitStore(processA!.db)
    });
    const limiterB = new FixedWindowRateLimiter({
      ...options,
      store: new PostgresRateLimitStore(processB!.db)
    });
    const nowMs = Date.now();

    const decisions = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        (index % 2 === 0 ? limiterA : limiterB).check("shared-client", nowMs)
      )
    );

    expect(decisions.filter((decision) => decision.allowed)).toHaveLength(5);
    expect(
      decisions.filter((decision) => !decision.allowed).every(
        (decision) => decision.remaining === 0 && decision.retryAfterSeconds > 0
      )
    ).toBe(true);
  });

  it("starts a new window after reset time and supports explicit reset", async () => {
    const limiter = limiterFor(processA!.db, 1);
    const startMs = Date.now();

    expect((await limiter.check("client", startMs)).allowed).toBe(true);
    expect((await limiter.check("client", startMs + 1)).allowed).toBe(false);
    expect((await limiter.check("client", startMs + 60_000)).allowed).toBe(true);

    await limiter.reset("client");
    expect((await limiter.check("client", startMs + 60_001)).allowed).toBe(true);
  });

  it("stores only hashed keys and prunes expired buckets", async () => {
    const email = `private-${randomUUID()}@example.com`;
    const store = new PostgresRateLimitStore(processA!.db, { pruneIntervalMs: 0 });
    const limiter = new FixedWindowRateLimiter({
      namespace: "integration:privacy",
      windowMs: 1_000,
      limit: 3,
      store
    });
    const startMs = Date.now() - 10_000;

    await limiter.check(email, startMs);
    const leaked = await processA!.db.execute(
      sql`select count(*)::int as total from rate_limit_buckets where key_hash like ${`%${email}%`}`
    );
    expect(leaked.rows[0]).toMatchObject({ total: 0 });

    await limiter.check(`other-${email}`, Date.now());
    const expired = await processA!.db.execute(
      sql`select count(*)::int as total from rate_limit_buckets where reset_at <= ${new Date(startMs + 1_000).toISOString()}::timestamptz`
    );
    expect(expired.rows[0]).toMatchObject({ total: 0 });
  });

  it("enforces one admin login limit across two API instances", async () => {
    const config = {
      useMockData: false,
      databaseUrl: testDatabaseUrl!,
      adminAuthRateLimitWindowMs: 60_000,
      adminAuthRateLimitPerIp: 100,
      adminAuthRateLimitPerAccount: 2
    };
    const instanceA = await buildTestApp(config);
    const instanceB = await buildTestApp(config);
    const email = `throttle-${randomUUID()}@example.com`;
    const attempt = (instance: typeof instanceA) =>
      instance.app.inject({
        method: "POST",
        url: "/v1/admin/auth/login",
        payload: { email, password: "wrong-secret-password" }
      });

    try {
      expect((await attempt(instanceA)).statusCode).toBe(401);
      expect((await attempt(instanceB)).statusCode).toBe(401);
      const limited = await attempt(instanceA);
      expect(limited.statusCode).toBe(429);
      expect(limited.json().error).toMatchObject({
        code: "admin_auth_rate_limit_exceeded"
      });
      expect((await attempt(instanceB)).statusCode).toBe(429);
    } finally {
      await instanceA.close();
      await instanceB.close();
    }
  });
});
