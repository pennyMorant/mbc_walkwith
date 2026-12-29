import { afterEach, describe, expect, it, vi } from "vitest";

import { ObjectCleanupRetryScheduler } from "../src/shared/object_cleanup/object_cleanup_retry_scheduler.js";
import { IntervalScheduler } from "../src/shared/scheduling/interval_scheduler.js";

describe("interval scheduler", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("logs a failed run and runs again until it stops", async () => {
    vi.useFakeTimers();
    const logger = testLogger();
    const run = vi.fn(async () => {
      throw new Error("database unavailable");
    });
    const scheduler = new IntervalScheduler(logger, {
      name: "synthetic scheduler",
      intervalMs: 60_000,
      run
    });

    scheduler.start();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(run).toHaveBeenCalledTimes(2);
    expect(logger.warn).toHaveBeenCalledTimes(2);

    await scheduler.stop();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("waits for the attempt in progress and starts no further one", async () => {
    let finish = () => {};
    const retryNextDue = vi.fn(
      () =>
        new Promise<{ status: string }>((resolve) => {
          finish = () => resolve({ status: "succeeded" });
        })
    );
    const scheduler = new ObjectCleanupRetryScheduler(
      "synthetic",
      { retryNextDue },
      testLogger(),
      { intervalMs: 60_000, batchSize: 10 }
    );
    const run = scheduler.runOnce();
    let stopped = false;
    const stop = scheduler.stop().then(() => {
      stopped = true;
    });
    await Promise.resolve();
    expect(stopped).toBe(false);

    finish();
    await Promise.all([run, stop]);
    expect(retryNextDue).toHaveBeenCalledTimes(1);
  });

  it("attempts at most a batch and reports the failures", async () => {
    const logger = testLogger();
    const retryNextDue = vi.fn(async () => ({ status: "failed" }));
    await new ObjectCleanupRetryScheduler(
      "synthetic",
      { retryNextDue },
      logger,
      { intervalMs: 60_000, batchSize: 3 }
    ).runOnce();
    expect(retryNextDue).toHaveBeenCalledTimes(3);
    expect(logger.warn).toHaveBeenCalledWith(
      { succeeded: 0, failed: 3 },
      expect.any(String)
    );
  });
});

function testLogger() {
  return { info: vi.fn(), warn: vi.fn() };
}
