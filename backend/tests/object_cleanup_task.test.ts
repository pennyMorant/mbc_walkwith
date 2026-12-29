import { describe, expect, it } from "vitest";

import {
  cleanupClaimEnd,
  nextCleanupAttemptAt,
  objectDeleteTimeoutMs
} from "../src/shared/object_cleanup/object_cleanup_task.js";

const now = new Date("2026-12-24T00:00:00.000Z");
const minute = 60_000;

describe("object cleanup policy", () => {
  it("backs off from a minute to six hours", () => {
    const delays = [1, 2, 3, 9, 10, 1_000].map(
      (attempts) =>
        (nextCleanupAttemptAt(attempts, now).getTime() - now.getTime()) / minute
    );
    expect(delays).toEqual([1, 2, 4, 256, 360, 360]);
  });

  it("gives a deletion up before its claim ends", () => {
    expect(cleanupClaimEnd(now).getTime() - now.getTime()).toBeGreaterThan(
      objectDeleteTimeoutMs * 2
    );
  });
});
