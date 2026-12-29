import { describe, expect, test } from "bun:test";

import {
  formatGroupDateTime
} from "../src/features/groups/group_presenters";

describe("group ministry presenters", () => {
  test("formats dates with the active locale", () => {
    expect(
      formatGroupDateTime("2026-07-13T12:00:00.000Z", "zh-CN")
    ).toContain("2026");
  });

  test("keeps empty and invalid values safe for display", () => {
    expect(formatGroupDateTime(null, "en-US")).toBe("");
    expect(formatGroupDateTime("not-a-date", "en-US")).toBe("not-a-date");
  });
});
