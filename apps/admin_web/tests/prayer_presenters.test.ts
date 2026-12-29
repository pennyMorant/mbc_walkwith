import {
  formatPrayerDateTime,
  prayerStatusTone,
  prayerVisibilityTone
} from "../src/features/prayer/prayer_presenters";

describe("prayer presenters", () => {
  test("maps moderation state to stable status badge tones", () => {
    expect(prayerStatusTone("approved")).toBe("success");
    expect(prayerStatusTone("hidden")).toBe("danger");
    expect(prayerStatusTone("archived")).toBe("neutral");
    expect(prayerStatusTone("pending")).toBe("warning");
    expect(prayerVisibilityTone("private")).toBe("danger");
    expect(prayerVisibilityTone("group")).toBe("info");
    expect(prayerVisibilityTone("public")).toBe("neutral");
  });

  test("formats canonical timestamps with the active locale", () => {
    expect(
      formatPrayerDateTime("2026-07-13T10:00:00.000Z", "en-US")
    ).toContain("2026");
    expect(formatPrayerDateTime("invalid", "en-US")).toBe("invalid");
  });
});
