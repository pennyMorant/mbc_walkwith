import { describe, expect, it } from "vitest";

import {
  formatAdminCalendarDate,
  formatAdminDate,
  formatAdminDateTime,
  formatAdminDateTimeRange,
  formatAdminShortDateTime
} from "../src/core/i18n/date_time";

describe("admin date and time formatting", () => {
  it("formats dates for each supported locale", () => {
    const value = "2026-10-20T19:30:00.000Z";
    expect(formatAdminDate(value, "en")).toContain("2026");
    expect(formatAdminDate(value, "es")).toContain("2026");
    expect(formatAdminDate(value, "zh-Hans")).toContain("2026");
    expect(formatAdminDate(value, "zh-Hant")).toContain("2026");
  });

  it("includes time and preserves invalid source values", () => {
    expect(formatAdminDateTime("2026-10-20T19:30:00.000Z", "en")).toMatch(/2026/);
    expect(formatAdminDateTime("not-a-date", "en")).toBe("not-a-date");
  });

  it("shortens a table moment and names the year only when it is not this year", () => {
    const zone = process.env.TZ;
    process.env.TZ = "UTC";
    try {
      const now = new Date("2026-12-24T12:00:00.000Z");
      const value = "2026-05-10T11:30:00.000Z";
      expect(formatAdminShortDateTime(value, "en", now)).toMatch(/^May 10\b.*11:30/);
      expect(formatAdminShortDateTime(value, "en", now)).not.toContain("2026");
      expect(formatAdminShortDateTime(value, "zh-Hans", now)).not.toContain("2026");
      expect(formatAdminShortDateTime("2025-05-10T11:30:00.000Z", "en", now)).toContain("2025");
      expect(formatAdminShortDateTime("not-a-date", "en", now)).toBe("not-a-date");
    } finally {
      process.env.TZ = zone ?? "UTC";
    }
  });

  it("names a calendar day as that day in any time zone", () => {
    // Read as a moment, 2026-05-03 is May 2 west of UTC.
    const zone = process.env.TZ;
    process.env.TZ = "America/Los_Angeles";
    try {
      expect(formatAdminDate("2026-05-03", "en")).toBe("May 2, 2026");
      expect(formatAdminCalendarDate("2026-05-03", "en")).toBe("May 3, 2026");
      expect(formatAdminCalendarDate("2026-05-03", "zh-Hans")).toBe("2026年5月3日");
      expect(formatAdminCalendarDate("not-a-date", "en")).toBe("not-a-date");
    } finally {
      process.env.TZ = zone ?? "UTC";
    }
  });

  it("names the day once for a range on one day", () => {
    const start = "2026-05-10T17:00:00.000Z";
    const sameDay = formatAdminDateTimeRange(start, "2026-05-10T18:30:00.000Z", "zh-Hans");
    const day = formatAdminDate(start, "zh-Hans");

    expect(sameDay.split(day)).toHaveLength(2);
    expect(sameDay).toBe(`${formatAdminDateTime(start, "zh-Hans")}–18:30`);
    expect(formatAdminDateTimeRange(start, "2026-05-10T18:30:00.000Z", "en")).toMatch(
      /^May 10, 2026.*5:00\sPM–6:30\sPM$/
    );
  });

  it("names both days for a range over several days, and the start alone without an end", () => {
    const start = "2026-05-10T17:00:00.000Z";
    const range = formatAdminDateTimeRange(start, "2026-05-12T18:00:00.000Z", "en");

    expect(range).toContain("May 10, 2026");
    expect(range).toContain("May 12, 2026");
    expect(formatAdminDateTimeRange(start, null, "en")).toBe(formatAdminDateTime(start, "en"));
  });
});
