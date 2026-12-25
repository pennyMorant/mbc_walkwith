import { describe, expect, test } from "bun:test";

import {
  createGivingReconciliationFilters,
  createGivingStatementGenerateForm,
  createGivingTransactionFilters,
  createGivingFundForm,
  fillGivingFundForm,
  givingFundCreatePayload,
  givingFundUpdatePayload,
  givingFundFormProblems,
  isGivingFundCodeValid,
  givingFilterSnapshot,
  givingStatementGeneratePayload,
  parseTargetAmountCents,
  renewGivingStatementGenerateRequest,
  resetGivingFundForm
} from "../src/features/giving/giving_workspace_models";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("giving workspace models", () => {
  test("keeps one statement submission id through retries and makes a new one after a statement is generated", () => {
    const form = createGivingStatementGenerateForm(2026);
    form.userId = "  member-1 ";
    form.donorEmail = " donor@example.com ";

    // Generating again after a failure or a lost answer sends the same id,
    // even if the admin changed the donor meanwhile: the backend then
    // refuses instead of generating a second statement.
    const sent = givingStatementGeneratePayload(form);
    expect(sent).toEqual({
      clientRequestId: form.clientRequestId,
      userId: "member-1",
      donorName: undefined,
      donorEmail: "donor@example.com"
    });
    expect(sent.clientRequestId).toMatch(uuid);
    form.donorName = "Synthetic Donor";
    const retried = givingStatementGeneratePayload(form);
    expect(retried.clientRequestId).toBe(sent.clientRequestId);
    expect(retried.donorName).toBe("Synthetic Donor");

    // A generated statement, and a new page visit, start a new submission.
    renewGivingStatementGenerateRequest(form);
    expect(form.clientRequestId).toMatch(uuid);
    expect(form.clientRequestId).not.toBe(sent.clientRequestId);
    expect(createGivingStatementGenerateForm(2026).clientRequestId).not.toBe(
      form.clientRequestId
    );
  });

  test("keeps editable finance filters separate from applied snapshots", () => {
    const form = createGivingTransactionFilters(2026);
    form.category = "  missions  ";
    form.query = "  donor@example.com  ";

    expect(givingFilterSnapshot(form)).toEqual({
      year: 2026,
      status: "",
      reconciliationStatus: "",
      category: "missions",
      fundId: "",
      query: "donor@example.com"
    });
    expect(form.category).toBe("  missions  ");
  });

  test("validates stable fund codes through the shared contract", () => {
    expect(isGivingFundCodeValid("community_care")).toBeTrue();
    expect(isGivingFundCodeValid("building-2026")).toBeTrue();
    expect(isGivingFundCodeValid("Community Care")).toBeFalse();
    expect(isGivingFundCodeValid("community care")).toBeFalse();
  });

  test("names each fund field that is missing or wrong when Save is pressed", () => {
    const form = createGivingFundForm();
    Object.assign(form, {
      code: "Community Care",
      description: "x".repeat(501),
      targetAmountDollars: "12.345",
      sort: 3_000_000_000
    });

    expect(givingFundFormProblems(form, (key) => key)).toEqual({
      name: "form.required",
      code: "Fund code must use lowercase letters, numbers, hyphens, or underscores.",
      description: "givingDrawer.fund.descriptionTooLong",
      targetAmountDollars: "givingDrawer.fund.targetAmountInvalid",
      sort: "givingDrawer.fund.sortInvalid"
    });
    form.code = "";
    form.name = "x".repeat(121);
    expect(givingFundFormProblems(form, (key) => key)).toMatchObject({
      name: "givingDrawer.fund.nameTooLong",
      code: "form.required"
    });
  });

  test("parses target dollars without silent rounding", () => {
    expect(parseTargetAmountCents("")).toEqual({ valid: true, value: null });
    expect(parseTargetAmountCents("12.34")).toEqual({
      valid: true,
      value: 1234
    });
    expect(parseTargetAmountCents("12.345").valid).toBeFalse();
    expect(parseTargetAmountCents("999999999999").valid).toBeFalse();
  });

  test("keeps fund code out of update intents", () => {
    const form = createGivingFundForm();
    Object.assign(form, {
      code: "community_care",
      name: "  Community Care  ",
      description: "  Local mercy ministry.  ",
      status: "active",
      targetAmountDollars: "2500.00",
      sort: 4.9
    });

    expect(Object.values(givingFundFormProblems(form, (key) => key))).toEqual([
      null,
      null,
      null,
      null,
      null
    ]);
    expect(givingFundCreatePayload(form)).toEqual({
      code: "community_care",
      name: "Community Care",
      description: "Local mercy ministry.",
      status: "active",
      targetAmountCents: 250000,
      sort: 4
    });
    expect(givingFundUpdatePayload(form)).toEqual({
      name: "Community Care",
      description: "Local mercy ministry.",
      status: "active",
      targetAmountCents: 250000,
      sort: 4
    });
    expect(givingFundUpdatePayload(form)).not.toHaveProperty("code");
  });

  test("fills and resets the form from canonical fund state", () => {
    const form = createGivingFundForm();
    fillGivingFundForm(form, {
      id: "fund-1",
      code: "missions",
      name: "Missions",
      description: "Global missions.",
      status: "paused",
      targetAmountCents: 12345,
      sort: 8,
      totalAmountCents: 5000,
      transactionCount: 2,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z"
    });
    expect(form.targetAmountDollars).toBe("123.45");
    expect(form.status).toBe("paused");

    resetGivingFundForm(form);
    expect(form).toEqual(createGivingFundForm());
  });
});
