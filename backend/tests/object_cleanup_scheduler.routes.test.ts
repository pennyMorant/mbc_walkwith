import { afterEach, describe, expect, it, vi } from "vitest";

import { MediaCleanupService } from "../src/modules/media/media_cleanup.service.js";
import { SermonAudioCleanupService } from "../src/modules/sermons/sermon_audio_cleanup.service.js";
import { buildTestApp } from "./route_test_harness.js";

describe("object cleanup retry in the app", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("retries media and sermon audio deletions until the app closes", async () => {
    const media = vi.spyOn(MediaCleanupService.prototype, "retryNextDue");
    const audio = vi.spyOn(SermonAudioCleanupService.prototype, "retryNextDue");
    const harness = await buildTestApp({
      objectCleanupRetrySchedulerEnabled: true,
      objectCleanupRetrySchedulerIntervalMs: 1_000
    });
    await expect.poll(() => media.mock.calls.length, { timeout: 3_000 }).toBe(1);
    expect(audio).toHaveBeenCalledTimes(1);

    await harness.close();
    await new Promise((resolve) => setTimeout(resolve, 1_100));
    expect(media).toHaveBeenCalledTimes(1);
  });
});
