import type { CareRequestAdmin } from "@mbc/api-contracts";
import { describe, expect, test } from "bun:test";

import {
  careFilterSnapshot,
  careRequestEditorForm,
  careRequestPayloadFromForm
} from "../src/features/care/care_workspace_models";

describe("care workspace models", () => {
  test("snapshots normalized filters only when the page applies them", () => {
    expect(
      careFilterSnapshot({ query: "  prayer  ", status: "in_progress" })
    ).toEqual({ query: "prayer", status: "in_progress", limit: 100 });
  });

  test("fills the form from a request and trims what it sends", () => {
    const form = careRequestEditorForm({
      status: "in_progress",
      privacyLevel: "assigned_team",
      assigneeAdminUserId: null,
      internalNote: "  Keep private.  ",
      nextFollowUpAt: new Date("2026-10-25T09:30").toISOString()
    } as CareRequestAdmin);

    expect(form.nextContactDay).toBe("2026-10-25");
    expect(careRequestPayloadFromForm(form)).toEqual({
      status: "in_progress",
      privacyLevel: "assigned_team",
      assigneeAdminUserId: null,
      nextFollowUpAt: new Date("2026-10-25T12:00").toISOString(),
      internalNote: "Keep private."
    });
  });
});
