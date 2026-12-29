import { describe, expect, it } from "bun:test";

import {
  createNewcomerListFilterForm,
  newcomerListFilterSnapshot,
  sameNewcomerListFilters
} from "../src/features/newcomers/newcomer_workspace_models";

describe("newcomer workspace models", () => {
  it("creates stable applied filters without mutating the draft", () => {
    const filters = createNewcomerListFilterForm();
    filters.query = "  Jordan  ";
    filters.status = "contacted";

    const snapshot = newcomerListFilterSnapshot(filters);

    expect(snapshot).toEqual({ query: "Jordan", status: "contacted" });
    expect(filters.query).toBe("  Jordan  ");
    expect(sameNewcomerListFilters(snapshot, { ...snapshot })).toBe(true);
  });
});
