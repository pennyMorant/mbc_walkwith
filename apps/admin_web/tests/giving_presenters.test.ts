import { describe, expect, test } from "bun:test";

import {
  givingDisputeStatusSchema,
  givingFundStatusSchema,
  givingReconciliationStatusSchema,
  givingStatementStatusSchema,
  givingTransactionStatusSchema,
  paymentProviderEventStatusSchema
} from "@mbc/api-contracts";

import { givingMessages } from "../src/core/i18n/giving_messages";
import {
  formatGivingCurrency,
  formatGivingDateTime,
  givingFundFilterItems,
  givingFundName,
  givingFundProgress,
  givingGiftCount,
  givingEventStatusTone,
  givingFundStatusTone,
  givingLabel,
  givingStatusItems,
  givingStatusTone,
  givingSummaryCaption,
  givingYearItems
} from "../src/features/giving/giving_presenters";

const fund = {
  id: "fund-missions",
  code: "missions",
  name: "Missions",
  description: "Global missions.",
  status: "active" as const,
  targetAmountCents: 20000,
  sort: 1,
  totalAmountCents: 5000,
  transactionCount: 2,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z"
};

describe("giving presenters", () => {
  test("formats money and time using the active locale", () => {
    expect(formatGivingCurrency(123456, "USD", "en-US")).toBe("$1,234.56");
    expect(formatGivingCurrency(123456, "USD", "es")).toContain("1234,56");
    expect(formatGivingDateTime(fund.createdAt, "zh-Hans")).toContain("2026");
    expect(formatGivingDateTime(null, "en-US")).toBe("—");
  });

  test("builds canonical fund filters and labels", () => {
    expect(givingFundFilterItems([fund], "All funds")).toEqual([
      { title: "All funds", value: "" },
      { title: "Missions", value: "fund-missions" }
    ]);
    expect(givingFundName([fund], fund.id, "Not set")).toBe("Missions");
    expect(givingFundName([fund], null, "Not set")).toBe("Not set");
  });

  test("presents target progress without exceeding the bar", () => {
    expect(givingFundProgress(fund)).toBe(25);
    expect(
      givingFundProgress({ ...fund, totalAmountCents: 30000 })
    ).toBe(100);
    expect(
      givingFundProgress({ ...fund, targetAmountCents: null })
    ).toBeNull();
  });

  test("names giving codes in the admin's language", () => {
    const zh = translator("zh-Hans");
    expect(givingLabel(zh, "transactionStatus", "succeeded")).toBe("成功");
    expect(givingLabel(zh, "provider", "stripe")).toBe("Stripe");
    expect(givingLabel(zh, "category", "missions")).toBe("宣教");
    // A category the church typed itself shows as entered.
    expect(givingLabel(zh, "category", "youth_camp")).toBe("youth_camp");
    expect(
      givingStatusItems(translator("en"), "statementStatus", ["ready", "sent"])
    ).toEqual([
      { title: "All", value: "" },
      { title: "Ready", value: "ready" },
      { title: "Sent", value: "sent" }
    ]);
  });

  test("offers years from this year back to the earliest the API accepts", () => {
    const years = givingYearItems(2026);
    expect(years[0]).toEqual({ title: "2026", value: 2026 });
    expect(years.at(-1)).toEqual({ title: "2000", value: 2000 });
    expect(years).toHaveLength(27);
  });

  test("counts gifts in a natural phrase", () => {
    expect(givingGiftCount(translator("en"), 1)).toBe("1 gift");
    expect(givingGiftCount(translator("en"), 3)).toBe("3 gifts");
    expect(givingGiftCount(translator("es"), 0)).toBe("0 donaciones");
    expect(givingGiftCount(translator("zh-Hans"), 2)).toBe("2 笔");
  });

  test("says what the totals count", () => {
    const en = translator("en");
    const applied = { year: 2026, status: "", fundId: "", category: "", query: "" };
    expect(givingSummaryCaption(en, applied, 2026)).toBe("Received in 2026, less refunds and lost disputes");
    expect(givingSummaryCaption(en, { ...applied, fundId: "fund-1" }, 2025)).toBe(
      "Received in 2025, less refunds and lost disputes, for the transaction filters"
    );
  });

  test("gives every gift, statement, event and fund status a badge tone", () => {
    expect(givingStatusTone("succeeded")).toBe("success");
    expect(givingStatusTone("ready")).toBe("success");
    expect(givingStatusTone("sent")).toBe("success");
    expect(givingStatusTone("refunded")).toBe("info");
    expect(givingStatusTone("pending")).toBe("warning");
    expect(givingStatusTone("failed")).toBe("danger");
    expect(givingEventStatusTone("processed")).toBe("success");
    expect(givingEventStatusTone("received")).toBe("info");
    expect(givingEventStatusTone("ignored")).toBe("neutral");
    expect(givingEventStatusTone("failed")).toBe("danger");
    expect(givingFundStatusTone("active")).toBe("success");
    expect(givingFundStatusTone("paused")).toBe("warning");
    for (const status of givingFundStatusSchema.options) {
      expect(["success", "warning", "neutral"]).toContain(givingFundStatusTone(status));
    }
  });

  test("has a name for every giving code in every admin locale", () => {
    const codes = {
      transactionStatus: givingTransactionStatusSchema.options,
      reconciliationStatus: givingReconciliationStatusSchema.options,
      disputeStatus: givingDisputeStatusSchema.options,
      statementStatus: givingStatementStatusSchema.options,
      eventStatus: paymentProviderEventStatusSchema.options
    };
    const english = Object.keys(givingMessages.en).sort();
    for (const [locale, messages] of Object.entries(givingMessages)) {
      expect(Object.keys(messages).sort()).toEqual(english);
      for (const value of Object.values(messages)) expect(value.trim()).not.toBe("");
      for (const [group, values] of Object.entries(codes)) {
        for (const value of values) {
          expect(messages).toHaveProperty([`givingLabel.${group}.${value}`]);
        }
      }
      if (locale !== "en") {
        expect(messages["givingLabel.transactionStatus.succeeded"]).not.toBe("Succeeded");
      }
    }
  });
});

function translator(locale: keyof typeof givingMessages) {
  const messages: Record<string, string> = givingMessages[locale];
  return (key: string) =>
    key === "common.all" ? "All" : (messages[key] ?? key);
}
