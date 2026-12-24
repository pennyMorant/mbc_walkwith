// Loads the browser globals and Vue the way component tests do.
import "./support/render_vue";

import { describe, expect, test } from "bun:test";

const drawerPath = "../src/features/giving/components/";
const drawer = await Bun.file(
  new URL(`${drawerPath}GivingTransactionDrawer.vue`, import.meta.url)
).text();
const { givingMessages } = await import("../src/core/i18n/giving_messages");
const { useI18n } = await import("../src/core/i18n/i18n");

const locales = ["en", "es", "zh-Hans", "zh-Hant"] as const;
// Characters only Simplified Chinese writes this way; Traditional copy must not use them.
const simplifiedOnly = /[们这个说为发证导设户关见门审过须应创复务据录删开间时选结报现额类费账净争议证产码标笔记会话来错误处钮]/;

describe("giving transaction drawer", () => {
  test("shows Stripe's payer beside the donor of record", () => {
    expect(drawer).toContain(":subtitle=\"transaction.donorName ||");
    expect(drawer).toContain(":subtitle=\"transaction.donorEmail ||");
    expect(drawer).toContain(":title=\"t('givingDrawer.transaction.payer')\"");
    expect(drawer).toContain(":subtitle=\"transaction.billingName ||");
    expect(drawer).toContain(":title=\"t('givingDrawer.transaction.payerEmail')\"");
    expect(drawer).toContain(":subtitle=\"transaction.billingEmail ||");
  });

  test("drawer and statement copy is written in every admin language", async () => {
    const files = [
      "GivingTransactionDrawer.vue",
      "GivingProviderEventDrawer.vue",
      "GivingFundDrawer.vue",
      "GivingStatementGeneratorCard.vue"
    ];
    const keys = new Set<string>();
    for (const file of files) {
      const text = await Bun.file(new URL(`${drawerPath}${file}`, import.meta.url)).text();
      for (const match of text.matchAll(/\bt\(\s*["']([^"']+)["']/g)) {
        if (match[1]!.startsWith("giving")) keys.add(match[1]!);
      }
    }
    expect(keys.size).toBeGreaterThan(40);
    for (const key of keys) {
      for (const locale of locales) {
        expect(givingMessages[locale][key], `${locale} ${key}`).toBeTruthy();
      }
      if (!["givingDrawer.transaction.anonymous"].includes(key)) {
        expect(givingMessages.es[key], `es ${key}`).not.toBe(givingMessages.en[key]);
      }
      expect(givingMessages["zh-Hant"][key], `zh-Hant ${key}`).not.toMatch(simplifiedOnly);
    }
  });

  test("provider notifications are described without webhook jargon", () => {
    for (const locale of locales) {
      expect(givingMessages[locale]["givingPage.events.subtitle"]).not.toMatch(/webhook/i);
    }
  });

  test("the statement asks for a member by name, never a typed id", async () => {
    const generator = await Bun.file(
      new URL(`${drawerPath}GivingStatementGeneratorCard.vue`, import.meta.url)
    ).text();
    expect(generator).toContain("<AdminMemberPicker");
    expect(generator).not.toContain("t('User ID')");
  });

  test("a fund's status and code read in the admin's language", async () => {
    const { givingLabel } = await import("../src/features/giving/giving_presenters");
    const fundDrawer = await Bun.file(
      new URL(`${drawerPath}GivingFundDrawer.vue`, import.meta.url)
    ).text();
    expect(fundDrawer).toContain('givingLabel(t, "fundStatus", fund.status)');
    expect(fundDrawer).not.toContain("t(fund.status)");
    useI18n().setLocale("zh-Hant");
    const t = useI18n().t;
    expect(givingLabel(t, "fundStatus", "active")).toBe("啟用");
    // The fund code is a code, not an error code.
    expect(t("givingDrawer.fund.code")).toBe("代碼");
    useI18n().setLocale("en");
  });
});
