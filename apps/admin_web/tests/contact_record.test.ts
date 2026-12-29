import { describe, expect, test } from "bun:test";

import {
  changedFields,
  contactDayInput,
  contactDayMoment,
  contactIsDue
} from "../src/core/contact/contact_record";

describe("the day to contact someone next", () => {
  test("survives the date field and the backend", () => {
    expect(contactDayInput(contactDayMoment("2026-11-08"))).toBe("2026-11-08");
    expect(contactDayMoment("")).toBeNull();
    // What a cleared date field holds.
    expect(contactDayMoment(null)).toBeNull();
    expect(contactDayInput("invalid")).toBe("");
  });

  test("is due all that day and after, not before", () => {
    const morning = new Date("2026-11-08T00:05");
    expect(contactIsDue(contactDayMoment("2026-11-08"), morning)).toBe(true);
    expect(contactIsDue(contactDayMoment("2026-11-01"), morning)).toBe(true);
    expect(contactIsDue(contactDayMoment("2026-11-09"), morning)).toBe(false);
    expect(contactIsDue(null, morning)).toBe(false);
  });
});

test("only the changed fields are sent", () => {
  expect(changedFields({ a: 1, b: null }, { a: 1, b: null })).toBeNull();
  expect(changedFields({ a: 1, b: null }, { a: 1, b: 2 } as never)).toEqual({ b: null });
});
