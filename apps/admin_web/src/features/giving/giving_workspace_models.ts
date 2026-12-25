import {
  givingFundCodeSchema,
  givingFundUpsertRequestSchema,
  type GivingFund,
  type GivingFundStatus,
  type GivingFundUpdateRequest,
  type GivingFundUpsertRequest,
  type GivingReconciliationStatus,
  type GivingStatementGenerateRequest,
  type GivingStatementStatus,
  type GivingTransactionStatus,
  type PaymentProviderEventStatus
} from "@mbc/api-contracts";

export type GivingTransactionFilterForm = {
  year: number;
  status: GivingTransactionStatus | "";
  reconciliationStatus: GivingReconciliationStatus | "";
  category: string;
  fundId: string;
  query: string;
};

export type GivingStatementFilterForm = {
  year: number;
  status: GivingStatementStatus | "";
  query: string;
};

export type GivingProviderEventFilterForm = {
  provider: string;
  status: PaymentProviderEventStatus | "";
  query: string;
};

export type GivingFundFilterForm = {
  status: GivingFundStatus | "";
  query: string;
};

export type GivingReconciliationFilterForm = {
  year: number;
  provider: string;
  status: GivingReconciliationStatus | "";
  fundId: string;
};

export function createGivingTransactionFilters(
  year: number
): GivingTransactionFilterForm {
  return {
    year,
    status: "",
    reconciliationStatus: "",
    category: "",
    fundId: "",
    query: ""
  };
}

export function createGivingStatementFilters(
  year: number
): GivingStatementFilterForm {
  return { year, status: "", query: "" };
}

export function createGivingProviderEventFilters(): GivingProviderEventFilterForm {
  return { provider: "stripe", status: "", query: "" };
}

export function createGivingFundFilters(): GivingFundFilterForm {
  return { status: "", query: "" };
}

export function createGivingReconciliationFilters(
  year: number
): GivingReconciliationFilterForm {
  return { year, provider: "stripe", status: "", fundId: "" };
}

export function givingFilterSnapshot<T extends Record<string, unknown>>(
  form: T
): Readonly<T> {
  return Object.fromEntries(
    Object.entries(form).map(([key, value]) => [
      key,
      typeof value === "string" ? value.trim() : value
    ])
  ) as T;
}

export function sameGivingFilters(
  first: Record<string, unknown>,
  second: Record<string, unknown>
) {
  const keys = Object.keys(first);
  return (
    keys.length === Object.keys(second).length &&
    keys.every((key) => first[key] === second[key])
  );
}

/**
 * The statement generator's form. `clientRequestId` names one submission:
 * it stays while the admin retries a failed or unanswered generate, so the
 * backend returns the statement a lost answer already generated, and a new
 * one comes once a statement is generated, when the backend refuses the id
 * as already used for another year or donor, and with every page visit.
 */
export type GivingStatementGenerateForm = {
  clientRequestId: string;
  year: number;
  userId: string;
  donorName: string;
  donorEmail: string;
};

export function createGivingStatementGenerateForm(
  year: number
): GivingStatementGenerateForm {
  return {
    clientRequestId: crypto.randomUUID(),
    year,
    userId: "",
    donorName: "",
    donorEmail: ""
  };
}

export function givingStatementGeneratePayload(
  form: GivingStatementGenerateForm
): GivingStatementGenerateRequest {
  return {
    clientRequestId: form.clientRequestId,
    userId: form.userId.trim() || null,
    donorName: form.donorName.trim() || undefined,
    donorEmail: form.donorEmail.trim() || null
  };
}

/** After a statement is generated, the next generate is a new submission. */
export function renewGivingStatementGenerateRequest(
  form: GivingStatementGenerateForm
) {
  form.clientRequestId = crypto.randomUUID();
}

export type GivingFundForm = {
  code: string;
  name: string;
  description: string;
  status: GivingFund["status"];
  targetAmountDollars: string;
  sort: number;
};

export function createGivingFundForm(): GivingFundForm {
  return {
    code: "",
    name: "",
    description: "",
    status: "draft",
    targetAmountDollars: "",
    sort: 0
  };
}

export function fillGivingFundForm(form: GivingFundForm, fund: GivingFund) {
  form.code = fund.code;
  form.name = fund.name;
  form.description = fund.description;
  form.status = fund.status;
  form.targetAmountDollars =
    fund.targetAmountCents == null
      ? ""
      : (fund.targetAmountCents / 100).toFixed(2);
  form.sort = fund.sort;
}

export function resetGivingFundForm(form: GivingFundForm) {
  Object.assign(form, createGivingFundForm());
}

export function isGivingFundCodeValid(code: string) {
  return givingFundCodeSchema.safeParse(code).success;
}

/**
 * What the fund form is missing or has wrong when Save is pressed
 * (`use_form_check`): a message per field, or null. Each field is checked
 * against the shared upsert contract the save sends.
 */
export function givingFundFormProblems(
  form: GivingFundForm,
  t: (key: string) => string
) {
  const fields = givingFundUpsertRequestSchema.shape;
  const fits = (schema: { safeParse(value: unknown): { success: boolean } }, value: unknown) =>
    schema.safeParse(value).success;
  return {
    name: !form.name.trim()
      ? t("form.required")
      : fits(fields.name, form.name)
        ? null
        : t("givingDrawer.fund.nameTooLong"),
    code: !form.code.trim()
      ? t("form.required")
      : isGivingFundCodeValid(form.code)
        ? null
        : t("Fund code must use lowercase letters, numbers, hyphens, or underscores."),
    description: fits(fields.description, form.description)
      ? null
      : t("givingDrawer.fund.descriptionTooLong"),
    targetAmountDollars: parseTargetAmountCents(form.targetAmountDollars).valid
      ? null
      : t("givingDrawer.fund.targetAmountInvalid"),
    sort: fits(fields.sort, normalizeInteger(form.sort))
      ? null
      : t("givingDrawer.fund.sortInvalid")
  };
}

export function givingFundCreatePayload(
  form: GivingFundForm
): GivingFundUpsertRequest {
  const target = requireTargetAmount(form.targetAmountDollars);
  return givingFundUpsertRequestSchema.parse({
    code: form.code.trim(),
    name: form.name.trim(),
    description: form.description.trim(),
    status: form.status,
    targetAmountCents: target,
    sort: normalizeInteger(form.sort)
  });
}

export function givingFundUpdatePayload(
  form: GivingFundForm
): GivingFundUpdateRequest {
  const createPayload = givingFundCreatePayload(form);
  return {
    name: createPayload.name,
    description: createPayload.description,
    status: createPayload.status,
    targetAmountCents: createPayload.targetAmountCents,
    sort: createPayload.sort
  };
}

export function parseTargetAmountCents(value: string): {
  valid: boolean;
  value: number | null;
} {
  const clean = value.trim();
  if (!clean) {
    return { valid: true, value: null };
  }
  if (!/^\d+(?:\.\d{1,2})?$/.test(clean)) {
    return { valid: false, value: null };
  }
  const [whole, fraction = ""] = clean.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents > 2_147_483_647) {
    return { valid: false, value: null };
  }
  return { valid: true, value: cents };
}

function requireTargetAmount(value: string) {
  const target = parseTargetAmountCents(value);
  if (!target.valid) {
    throw new Error("Invalid giving fund target amount.");
  }
  return target.value;
}

function normalizeInteger(value: number) {
  return Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
}
