import { describe, expect, test } from "bun:test";

import "./support/render_vue";

const { useI18n } = await import("../src/core/i18n/i18n");

// The people, care, system and ministry pages, and the giving drawers and
// statement generator.
const sources = [
  "features/{members,users,groups,prayer,care,newcomers,notifications,audit,discipleship,reading-plans,serving,courses,jobs}/**/*.{vue,ts}",
  "features/giving/components/{GivingFundDrawer,GivingProviderEventDrawer,GivingTransactionDrawer,GivingStatementGeneratorCard}.vue",
  "features/giving/composables/use_giving_commands.ts"
];

// Words Spanish writes as English does.
const sameInSpanish = new Set(["Material", "Roles"]);

async function literalKeys() {
  const root = new URL("../src/", import.meta.url).pathname;
  const keys = new Map<string, string>();
  for (const pattern of sources) {
    for await (const file of new Bun.Glob(pattern).scan(root)) {
      const source = await Bun.file(root + file).text();
      for (const match of source.matchAll(/\bt\(\s*["']([^"'{}]+)["']/g)) {
        keys.set(match[1] ?? "", file);
      }
    }
  }
  return keys;
}

describe("admin copy coverage", () => {
  test("every word these pages look up reads in all four languages", async () => {
    const { setLocale, t } = useI18n();
    const missing: string[] = [];
    for (const [key, file] of await literalKeys()) {
      const named = /^[a-zA-Z]+(\.[a-zA-Z0-9_]+)+$/.test(key);
      for (const locale of ["en", "es", "zh-Hans", "zh-Hant"] as const) {
        setLocale(locale);
        // An English sentence used as its own key reads in English as written.
        const same = locale === "es" && sameInSpanish.has(key);
        if (t(key) === key && !same && (named || locale !== "en")) {
          missing.push(`${locale}: ${key} (${file})`);
        }
      }
    }
    setLocale("en");
    expect(missing).toEqual([]);
  });
});
