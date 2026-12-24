import { describe, expect, test } from "bun:test";

const drawer = await Bun.file(
  new URL(
    "../src/features/giving/components/GivingTransactionDrawer.vue",
    import.meta.url
  )
).text();
const i18n = await Bun.file(
  new URL("../src/core/i18n/i18n.ts", import.meta.url)
).text();

describe("giving transaction drawer", () => {
  test("shows Stripe's payer beside the donor of record", () => {
    expect(drawer).toContain(":subtitle=\"transaction.donorName ||");
    expect(drawer).toContain(":subtitle=\"transaction.donorEmail ||");
    expect(drawer).toContain(":title=\"t('Payer (Stripe)')\"");
    expect(drawer).toContain(":subtitle=\"transaction.billingName ||");
    expect(drawer).toContain(":title=\"t('Payer email (Stripe)')\"");
    expect(drawer).toContain(":subtitle=\"transaction.billingEmail ||");
  });

  test("labels the payer in every admin locale", () => {
    for (const locale of ["messages.en", "messages.es", 'messages["zh-Hans"]', 'messages["zh-Hant"]']) {
      const marker = `Object.assign(${locale}, {\n  "Payer (Stripe)"`;
      const start = i18n.indexOf(marker);
      expect(start).toBeGreaterThanOrEqual(0);
      const block = i18n.slice(start, i18n.indexOf("\n});", start));
      expect(block).toContain('"Payer email (Stripe)"');
    }
  });
});
