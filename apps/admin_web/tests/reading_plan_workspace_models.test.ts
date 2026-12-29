import { describe, expect, it } from "bun:test";

import {
  createReadingPlanAssignmentFilterForm,
  createReadingPlanFilterForm,
  readingPlanAssignmentFilterSnapshot,
  readingPlanFilterSnapshot,
  sameReadingPlanAssignmentFilters,
  sameReadingPlanFilters
} from "../src/features/reading-plans/reading_plan_workspace_models";

describe("reading plan workspace models", () => {
  it("normalizes plan filters without mutating the draft", () => {
    const draft = createReadingPlanFilterForm();
    draft.query = "  grace  ";
    draft.locale = " en ";

    const snapshot = readingPlanFilterSnapshot(draft);

    expect(snapshot).toEqual({
      query: "grace",
      status: "",
      visibility: "",
      locale: "en"
    });
    expect(draft.query).toBe("  grace  ");
    expect(sameReadingPlanFilters(snapshot, { ...snapshot })).toBe(true);
  });

  it("normalizes assignment filters without mutating the draft", () => {
    const draft = createReadingPlanAssignmentFilterForm();
    draft.status = "paused";

    const snapshot = readingPlanAssignmentFilterSnapshot(draft);

    expect(snapshot).toEqual({ status: "paused" });
    expect(
      sameReadingPlanAssignmentFilters(snapshot, { ...snapshot })
    ).toBe(true);
  });
});
