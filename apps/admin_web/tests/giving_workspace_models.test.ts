import { describe, expect, test } from "bun:test";

import {
  createGivingReconciliationFilters,
  createGivingStatementGenerateForm,
  createGivingTransactionFilters,
  createGivingFundForm,
  fillGivingFundForm,
  givingFundCreatePayload,
  givingFundUpdatePayload,
  isGivingFundCodeValid,
  isGivingFundFormValid,
  givingFilterSnapshot,
  givingStatementGeneratePayload,
  parseTargetAmountCents,
  renewGivingStatementGenerateRequest,
  resetGivingFilters,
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
      category: "missions",
      fundId: "",
      query: "donor@example.com"
    });
    expect(form.category).toBe("  missions  ");
  });

  test("resets finance filters without replacing reactive identity", () => {
    const form = createGivingReconciliationFilters(2026);
    const identity = form;
    form.status = "needs_review";
    form.fundId = "fund-1";

    resetGivingFilters(form, createGivingReconciliationFilters(2026));

    expect(form).toBe(identity);
    expect(form).toEqual(createGivingReconciliationFilters(2026));
  });

  test("validates stable fund codes through the shared contract", () => {
    expect(isGivingFundCodeValid("community_care")).toBeTrue();
    expect(isGivingFundCodeValid("building-2026")).toBeTrue();
    expect(isGivingFundCodeValid("Community Care")).toBeFalse();
    expect(isGivingFundCodeValid("community care")).toBeFalse();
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

    expect(isGivingFundFormValid(form)).toBeTrue();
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
