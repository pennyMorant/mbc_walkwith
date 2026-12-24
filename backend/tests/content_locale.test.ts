import { supportedLocaleFromTag } from "@mbc/api-contracts";
import { describe, expect, it } from "vitest";

import { contentLocaleFromHeader } from "../src/modules/content-localization/content_locale.js";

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

  it("lets a script decide Chinese before a region", () => {
    expect(contentLocaleFromHeader("zh-Hans-HK")).toBe("zh-Hans");
    expect(contentLocaleFromHeader("zh-Hans-TW")).toBe("zh-Hans");
    expect(contentLocaleFromHeader("zh-Hant-CN")).toBe("zh-Hant");
    expect(supportedLocaleFromTag("zh_Hans_MO")).toBe("zh-Hans");
  });

  it("skips languages the client refuses and tags that name none", () => {
    expect(contentLocaleFromHeader("zh-Hant;q=0, es;q=0.5")).toBe("es");
    expect(contentLocaleFromHeader("es; q=0.0, zh-Hans")).toBe("zh-Hans");
    expect(contentLocaleFromHeader("es;q=0.01")).toBe("es");
    expect(contentLocaleFromHeader("*")).toBe("en");
    expect(contentLocaleFromHeader("")).toBe("en");
    expect(contentLocaleFromHeader(" , zh-TW")).toBe("zh-Hant");
  });

  it("takes the first language the App translates, else English", () => {
    expect(contentLocaleFromHeader("ja-JP, es-MX;q=0.8")).toBe("es");
    expect(contentLocaleFromHeader("es-419")).toBe("es");
    expect(contentLocaleFromHeader("fr-FR")).toBe("en");
    expect(contentLocaleFromHeader(undefined)).toBe("en");
    expect(contentLocaleFromHeader(["zh-Hant-MO"])).toBe("zh-Hant");
  });

  it("answers null for a single tag the App does not translate", () => {
    expect(supportedLocaleFromTag("ja-JP")).toBeNull();
    expect(supportedLocaleFromTag("en-GB")).toBe("en");
  });
});
