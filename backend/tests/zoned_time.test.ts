import { describe, expect, it } from "vitest";

import {
  addDays,
  dateInZone,
  weekdayOf,
  zonedInstant
} from "../src/shared/time/zoned_time.js";

describe("times where the church is", () => {
  const zone = "America/Los_Angeles";

  it("keeps the time of day over a clock change", () => {
    const at = (date: string, time = "10:30") =>
      zonedInstant(date, time, zone).toISOString();
    expect(at("2026-03-01")).toBe("2026-03-01T18:30:00.000Z");
    // Clocks go forward and back at 2:00 on these days.
    expect(at("2026-03-08")).toBe("2026-03-08T17:30:00.000Z");
    expect(at("2026-03-08", "01:30")).toBe("2026-03-08T09:30:00.000Z");
    expect(at("2026-11-01")).toBe("2026-11-01T18:30:00.000Z");
    expect(at("2026-11-01", "00:30")).toBe("2026-11-01T07:30:00.000Z");
    expect(zonedInstant("2026-12-27", "10:30", "Asia/Shanghai").toISOString()).toBe(
      "2026-12-27T02:30:00.000Z"
    );
  });

  it("names the church's day, not the server's", () => {
    expect(dateInZone(new Date("2026-12-28T03:00:00Z"), zone)).toBe("2026-12-27");
    expect(dateInZone(new Date("2026-12-27T08:00:00Z"), zone)).toBe("2026-12-27");
    expect(weekdayOf("2026-12-27")).toBe(0);
    expect(addDays("2026-12-27", 7)).toBe("2027-01-03");
    expect(addDays("2027-01-03", -7)).toBe("2026-12-27");
  });
});
