import { expect, it } from "vitest";

import { csvCell } from "../src/shared/csv.js";

it("quotes what would break a row", () => {
  expect(csvCell("Example, Member")).toBe('"Example, Member"');
  expect(csvCell('the "same"')).toBe('"the ""same"""');
  expect(csvCell("a\rb")).toBe('"a\rb"');
});

it("keeps typed text from running as a spreadsheet formula", () => {
  expect(csvCell('=HYPERLINK("https://example.com")')).toBe(
    `"'=HYPERLINK(""https://example.com"")"`
  );
  for (const start of ["+", "-", "@", "\t"]) {
    expect(csvCell(`${start}1`)).toBe(`'${start}1`);
  }
  expect(csvCell(-250)).toBe("-250");
});
