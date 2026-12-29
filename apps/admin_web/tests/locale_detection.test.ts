import "./support/browser_globals";

import { afterEach, describe, expect, test } from "bun:test";

import { useI18n } from "../src/core/i18n/i18n";

const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");

function browserLanguages(languages: string[]) {
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { languages }
  });
}

describe("admin language", () => {
  const { locale, resetLocaleToSystem, setLocale } = useI18n();

  afterEach(() => {
    if (original) Object.defineProperty(globalThis, "navigator", original);
    setLocale("en");
  });

  test("follows the browser's language, whatever form its tag takes", () => {
    for (const [tag, expected] of [
      ["zh-Hant-TW", "zh-Hant"],
      ["zh-MO", "zh-Hant"],
      ["zh-Hans-HK", "zh-Hans"],
      ["es-MX", "es"]
    ] as const) {
      browserLanguages(["ja", tag, "en"]);
      resetLocaleToSystem();
      expect({ tag, locale: locale.value }).toEqual({ tag, locale: expected });
    }
  });
});
