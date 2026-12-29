import {
  givingReconciliationStatusSchema,
  type GivingFund,
  type GivingFundStatus,
  type GivingStatementStatus,
  type GivingTransactionStatus,
  type PaymentProviderEventStatus
} from "@mbc/api-contracts";

import { formatAdminShortDateTime } from "@/core/i18n/date_time";
import type { AppLocale } from "@/core/i18n/i18n";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

export function formatGivingCurrency(
  amountCents: number | undefined,
  currency: string,
  locale: string
) {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 2
  }).format((amountCents ?? 0) / 100);
}

export function formatGivingDateTime(
  value: string | null | undefined,
  locale: string
) {
  if (!value) {
    return "—";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

/** A moment in a table cell, short; "—" when there is none. */
export function formatGivingShortDateTime(
  value: string | null | undefined,
  locale: AppLocale
) {
  return value ? formatAdminShortDateTime(value, locale) : "—";
}

/** The giving codes the page names: statuses, the provider and categories. */
export type GivingLabelGroup =
  | "transactionStatus"
  | "reconciliationStatus"
  | "disputeStatus"
  | "statementStatus"
  | "eventStatus"
  | "fundStatus"
  | "provider"
  | "category";

/**
 * The name for a code the giving API returns. Categories are free text, so a
 * category without a name yet shows as the backend sent it.
 */
export function givingLabel(
  t: (key: string) => string,
  group: GivingLabelGroup,
  value: string
) {
  const key = `givingLabel.${group}.${value}`;
  const label = t(key);
  return label === key ? value : label;
}

/** "1 gift" or "3 gifts" in the admin's language. */
export function givingGiftCount(t: (key: string) => string, count: number) {
  return count === 1
    ? t("givingPage.giftCount.one")
    : t("givingPage.giftCount.other").replace("{count}", String(count));
}

/** Status select items with "all" first, named for this page. */
export function givingStatusItems(
  t: (key: string) => string,
  group: GivingLabelGroup,
  values: readonly string[]
) {
  return [
    { title: t("common.all"), value: "" },
    ...values.map((value) => ({ title: givingLabel(t, group, value), value }))
  ];
}

/** The reconciliation statuses a giving filter offers, with "all" first. */
export function givingReconciliationItems(t: (key: string) => string) {
  return givingStatusItems(
    t,
    "reconciliationStatus",
    givingReconciliationStatusSchema.options
  );
}

/**
 * Years a giving filter offers, newest first: this year back to 2000, the
 * earliest year the giving API accepts.
 */
export function givingYearItems(currentYear: number) {
  const years: Array<{ title: string; value: number }> = [];
  for (let year = currentYear; year >= 2000; year -= 1) {
    years.push({ title: String(year), value: year });
  }
  return years;
}

/**
 * What the totals count. The backend totals succeeded gifts that match the
 * transaction filters, so the caption names the year and says when those
 * filters narrow the totals.
 */
export function givingSummaryCaption(
  t: (key: string) => string,
  applied: {
    year: number;
    status: string;
    reconciliationStatus: string;
    fundId: string;
    category: string;
    query: string;
  },
  summaryYear: number | null | undefined
) {
  const narrowed = Boolean(
    applied.status ||
      applied.reconciliationStatus ||
      applied.fundId ||
      applied.category ||
      applied.query
  );
  return t(
    narrowed ? "givingPage.totals.captionFiltered" : "givingPage.totals.caption"
  ).replace("{year}", String(summaryYear ?? applied.year));
}

export function givingFundFilterItems(funds: GivingFund[], allTitle: string) {
  return [
    { title: allTitle, value: "" },
    ...funds.map((fund) => ({ title: fund.name, value: fund.id }))
  ];
}

export function givingFundName(
  funds: GivingFund[],
  fundId: string | null,
  notSet: string
) {
  if (!fundId) {
    return notSet;
  }
  return funds.find((fund) => fund.id === fundId)?.name ?? fundId;
}

export function givingFundProgress(fund: GivingFund) {
  if (!fund.targetAmountCents || fund.targetAmountCents <= 0) {
    return null;
  }
  return Math.min(100, (fund.totalAmountCents / fund.targetAmountCents) * 100);
}

/** The badge tone of a gift's or a statement's status. */
export function givingStatusTone(
  status: GivingTransactionStatus | GivingStatementStatus
): AdminStatusTone {
  if (status === "succeeded" || status === "ready" || status === "sent") {
    return "success";
  }
  if (status === "refunded") {
    return "info";
  }
  if (status === "pending") {
    return "warning";
  }
  return "danger";
}

/** The badge tone of a payment provider event's status. */
export function givingEventStatusTone(status: PaymentProviderEventStatus): AdminStatusTone {
  if (status === "processed") {
    return "success";
  }
  if (status === "received") {
    return "info";
  }
  if (status === "ignored") {
    return "neutral";
  }
  return "danger";
}

/** The badge tone of a fund's status: open funds read as success. */
export function givingFundStatusTone(status: GivingFundStatus): AdminStatusTone {
  if (status === "active") {
    return "success";
  }
  if (status === "paused") {
    return "warning";
  }
  return "neutral";
}
