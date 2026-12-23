import { describe, expect, it } from "vitest";

import {
  contentLocaleFromHeader,
  contentLocaleFromTag
} from "../src/modules/content-localization/content_locale.js";

describe("content locale", () => {
  it("reads the script and region of Chinese tags in any form", () => {
    expect(contentLocaleFromHeader("zh-Hans-CN")).toBe("zh-Hans");
    expect(contentLocaleFromHeader("zh-Hant-TW")).toBe("zh-Hant");
    expect(contentLocaleFromHeader("zh-Hant-HK,en;q=0.8")).toBe("zh-Hant");
    expect(contentLocaleFromHeader("zh_TW")).toBe("zh-Hant");
    expect(contentLocaleFromHeader("zh-HK")).toBe("zh-Hant");
    expect(contentLocaleFromHeader("zh-CN")).toBe("zh-Hans");
    expect(contentLocaleFromHeader("zh")).toBe("zh-Hans");
    expect(contentLocaleFromHeader("zh-Hans")).toBe("zh-Hans");
  });

  it("takes the first language the App translates, else English", () => {
    expect(contentLocaleFromHeader("ja-JP, es-MX;q=0.8")).toBe("es");
    expect(contentLocaleFromHeader("es-419")).toBe("es");
    expect(contentLocaleFromHeader("fr-FR")).toBe("en");
    expect(contentLocaleFromHeader(undefined)).toBe("en");
    expect(contentLocaleFromHeader(["zh-Hant-MO"])).toBe("zh-Hant");
  });

  it("answers null for a single tag the App does not translate", () => {
    expect(contentLocaleFromTag("ja-JP")).toBeNull();
    expect(contentLocaleFromTag("en-GB")).toBe("en");
  });
});
