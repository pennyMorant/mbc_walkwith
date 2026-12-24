import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { effectScope, nextTick, ref } from "vue";

import type { SupportedLocale } from "@mbc/api-contracts";

// The browser globals the page reads when it picks a language.
const stored = new Map<string, string>();
const root = { lang: "" };
let browserLanguages: string[] = [];
const globals: Record<string, unknown> = {
  localStorage: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value)
  },
  document: { documentElement: root },
  navigator: {
    get languages() {
      return browserLanguages;
    }
  }
};
const originals = new Map(
  [...Object.keys(globals), "fetch"].map((key) => [
    key,
    Object.getOwnPropertyDescriptor(globalThis, key)
  ])
);
for (const [key, value] of Object.entries(globals)) {
  Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
}
afterAll(() => {
  for (const [key, descriptor] of originals) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else Reflect.deleteProperty(globalThis, key);
  }
});

const { readInitialLocale } = await import("../src/core/locale");
const { useLandingContent } = await import("../src/composables/use_landing_content");

const settled = async () => {
  await Bun.sleep(0);
  await nextTick();
};

describe("page language", () => {
  beforeEach(() => {
    stored.clear();
    root.lang = "";
  });

  test("starts in the browser's language, whatever form its tag takes", () => {
    for (const [tag, expected] of [
      ["zh-Hant-TW", "zh-Hant"],
      ["zh-MO", "zh-Hant"],
      ["zh-HK", "zh-Hant"],
      ["zh-Hans-HK", "zh-Hans"],
      ["zh-Hans-CN", "zh-Hans"],
      ["es-MX", "es"]
    ] as const) {
      browserLanguages = ["ja", tag, "en"];
      expect({ tag, locale: readInitialLocale() }).toEqual({ tag, locale: expected });
    }
    stored.set("mbc_public_locale", "es");
    browserLanguages = ["en"];
    expect(readInitialLocale()).toBe("es");
  });

  test("declares the language of the content shown, not of a failed switch", async () => {
    let online = true;
    globalThis.fetch = (async (input: string) => {
      if (!online) throw new TypeError("Failed to fetch");
      const locale = new URL(input).searchParams.get("locale");
      return Response.json({ data: { locale } });
    }) as unknown as typeof fetch;

    const locale = ref<SupportedLocale>("zh-Hans");
    const scope = effectScope();
    const landing = scope.run(() => useLandingContent(locale))!;
    expect(root.lang).toBe("zh-Hans");
    await settled();

    online = false;
    locale.value = "en";
    await settled();
    expect(landing.hasError.value).toBe(true);
    expect(root.lang).toBe("zh-Hans");

    online = true;
    await landing.retry();
    await nextTick();
    expect(root.lang).toBe("en");
    scope.stop();
  });
});
