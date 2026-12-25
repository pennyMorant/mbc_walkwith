import { afterEach, describe, expect, it, vi } from "vitest";

import { loadConfig } from "../src/config/env.js";

describe("loadConfig limits", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("limits the database pool, its waits and its statements by default", () => {
    for (const key of [
      "DB_POOL_MAX",
      "DB_CONNECTION_TIMEOUT_MS",
      "DB_STATEMENT_TIMEOUT_MS",
      "DB_IDLE_IN_TRANSACTION_TIMEOUT_MS"
    ]) {
      vi.stubEnv(key, "");
    }
    expect(loadConfig()).toMatchObject({
      dbPoolMax: 10,
      dbConnectionTimeoutMs: 10_000,
      dbStatementTimeoutMs: 30_000,
      dbIdleInTransactionTimeoutMs: 30_000
    });
  });

  it("reads the database limits", () => {
    vi.stubEnv("DB_POOL_MAX", "4");
    vi.stubEnv("DB_STATEMENT_TIMEOUT_MS", "45000");
    expect(loadConfig()).toMatchObject({
      dbPoolMax: 4,
      dbStatementTimeoutMs: 45_000
    });
  });

  it("retries object cleanup unless it is turned off", () => {
    vi.stubEnv("OBJECT_CLEANUP_RETRY_SCHEDULER_ENABLED", "");
    vi.stubEnv("OBJECT_CLEANUP_RETRY_SCHEDULER_INTERVAL_MS", "45000");
    vi.stubEnv("OBJECT_CLEANUP_RETRY_SCHEDULER_BATCH_SIZE", "8");
    expect(loadConfig()).toMatchObject({
      objectCleanupRetrySchedulerEnabled: true,
      objectCleanupRetrySchedulerIntervalMs: 45_000,
      objectCleanupRetrySchedulerBatchSize: 8
    });
    vi.stubEnv("OBJECT_CLEANUP_RETRY_SCHEDULER_ENABLED", "false");
    expect(loadConfig().objectCleanupRetrySchedulerEnabled).toBe(false);
  });

  it.each([
    ["DB_POOL_MAX", "0"],
    ["OBJECT_CLEANUP_RETRY_SCHEDULER_BATCH_SIZE", "0"],
    ["DB_STATEMENT_TIMEOUT_MS", "0"],
    ["DB_STATEMENT_TIMEOUT_MS", "30s"],
    ["DB_CONNECTION_TIMEOUT_MS", "-1"]
  ])("refuses to start with %s=%s", (key, value) => {
    vi.stubEnv(key, value);
    expect(() => loadConfig()).toThrow(`${key} must be an integer`);
  });
});
