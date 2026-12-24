import { describe, expect, test } from "bun:test";

import {
  careFilterSnapshot,
  careFollowUpPayloadFromForm,
  careRequestPayloadFromForm,
  createCareFollowUpEditorForm,
  createCareRequestEditorForm,
  dateTimeInputToIso,
  isoToDateTimeInput,
  loadCareRequestEditorForm,
  resetCareFollowUpEditorForm
} from "../src/features/care/care_workspace_models";

describe("care workspace models", () => {
  test("snapshots normalized filters only when the page applies them", () => {
    expect(
      careFilterSnapshot({ query: "  prayer  ", status: "in_progress" })
    ).toEqual({ query: "prayer", status: "in_progress", limit: 100 });
  });

  test("loads a request without replacing the reactive form identity", () => {
    const form = createCareRequestEditorForm();
    const identity = form;

    loadCareRequestEditorForm(form, {
      id: "care-1",
      userId: "member-1",
      memberDisplayName: "Grace Member",
      memberEmail: "grace@example.com",
      title: "Prayer support",
      body: "Please pray.",
      status: "assigned",
      privacyLevel: "assigned_team",
      assigneeAdminUserId: null,
      assigneeName: "",
      internalNote: "  Keep private.  ",
      nextFollowUpAt: "2026-10-25T18:30:00.000Z",
      followUps: [],
      version: 1,
      createdAt: "2026-10-24T18:30:00.000Z",
      updatedAt: "2026-10-25T18:30:00.000Z"
    });

    expect(form).toBe(identity);
    expect(form.status).toBe("assigned");
    expect(dateTimeInputToIso(form.nextFollowUpAt)).toBe(
      "2026-10-25T18:30:00.000Z"
    );
    expect(careRequestPayloadFromForm(form).internalNote).toBe("Keep private.");
  });

  test("normalizes and resets a follow-up intent", () => {
    const form = createCareFollowUpEditorForm();
    const identity = form;
    form.note = "  Called the member.  ";
    form.status = "planned";
    form.plannedAt = "2026-10-26T09:00";

    const payload = careFollowUpPayloadFromForm(form);
    expect(payload.note).toBe("Called the member.");
    expect(payload.plannedAt).toBe(new Date("2026-10-26T09:00").toISOString());

    resetCareFollowUpEditorForm(form);
    expect(form).toBe(identity);
    expect(form).toEqual({
      clientRequestId: expect.any(String),
      note: "",
      status: "completed",
      plannedAt: ""
    });
  });

  test("keeps one follow-up submission id through retries and makes a new one on reset", () => {
    const uuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
    const form = createCareFollowUpEditorForm();
    form.note = "Called the member.";

    // Adding again after a failure or a lost answer sends the same id, even
    // with an edited note: the backend then refuses instead of adding a
    // second follow-up.
    const sent = careFollowUpPayloadFromForm(form);
    expect(sent.clientRequestId).toMatch(uuid);
    expect(sent.clientRequestId).toBe(form.clientRequestId);
    form.note = "Called the member twice.";
    expect(careFollowUpPayloadFromForm(form).clientRequestId).toBe(
      sent.clientRequestId
    );

    // The page resets the form after a follow-up is added and when another
    // request is opened or the panel closed: a new submission.
    resetCareFollowUpEditorForm(form);
    expect(form.clientRequestId).toMatch(uuid);
    expect(form.clientRequestId).not.toBe(sent.clientRequestId);
    expect(createCareFollowUpEditorForm().clientRequestId).not.toBe(
      form.clientRequestId
    );
  });

  test("round-trips stored instants through a local datetime input", () => {
    const instant = "2026-11-08T17:45:00.000Z";
    expect(dateTimeInputToIso(isoToDateTimeInput(instant))).toBe(instant);
    expect(isoToDateTimeInput("invalid")).toBe("");
  });
});
