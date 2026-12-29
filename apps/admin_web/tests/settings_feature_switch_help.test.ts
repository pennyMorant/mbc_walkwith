import type { AppSetting } from "@mbc/api-contracts";
import { afterAll, describe, expect, test } from "bun:test";

import { settingDescription } from "../src/features/settings/settings_presenters";

// i18n.ts reads the stored locale when it loads and sets the page language.
// Vue loads first, while there is no document, so it renders nothing. The
// stand-ins are removed after the test, for the files that run next.
await import("vue");
const storage = new Map<string, string>();
const globals = globalThis as {
  localStorage?: Storage;
  document?: Document;
};
const addedGlobals = (["localStorage", "document"] as const).filter(
  (name) => globals[name] === undefined
);
globals.localStorage ??= {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => void storage.set(key, value),
  removeItem: (key: string) => void storage.delete(key)
} as Storage;
globals.document ??= { documentElement: {} } as Document;
const { useI18n } = await import("../src/core/i18n/i18n");

afterAll(() => {
  for (const name of addedGlobals) {
    delete globals[name];
  }
});

function featureSwitch(key: string): AppSetting {
  return {
    key,
    category: "features",
    label: key,
    description: "Seed description.",
    value: true,
    updatedAt: "2026-01-01T00:00:00.000Z"
  };
}

describe("feature switch help text", () => {
  test("explains in every locale what turning a switch off does", () => {
    const { setLocale, t } = useI18n();
    const english = new Map<string, string>();
    for (const locale of ["en", "es", "zh-Hans", "zh-Hant"] as const) {
      setLocale(locale);
      for (const key of ["features.prayerEnabled", "features.givingEnabled"]) {
        const help = settingDescription(featureSwitch(key), t);
        expect(help).not.toBe("Seed description.");
        if (locale === "en") {
          english.set(key, help);
        } else {
          expect(help).not.toBe(english.get(key));
        }
      }
    }
  });
});
