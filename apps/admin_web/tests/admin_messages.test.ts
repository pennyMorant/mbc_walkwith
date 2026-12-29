import { describe, expect, test } from "bun:test";

import { messageFiles, messagesIn } from "../src/core/i18n/messages";
import { auditRecordTypes } from "../src/features/audit/audit_record_types";
import { resourceMessages } from "../src/core/i18n/resource_messages";

const locales = ["en", "es", "zh-Hans", "zh-Hant"] as const;

describe("the admin's texts", () => {
  test("are in one file each, so no page's word replaces another's", () => {
    const seen = new Set<string>();
    const twice: string[] = [];
    for (const file of messageFiles) {
      for (const key of Object.keys(file.en)) {
        if (seen.has(key)) twice.push(key);
        seen.add(key);
      }
    }
    expect(twice).toEqual([]);
  });

  test("exist in all four languages: a page loads one and has no other to fall back on", () => {
    const missing: string[] = [];
    for (const file of messageFiles) {
      const keys = new Set(locales.flatMap((locale) => Object.keys(file[locale])));
      for (const key of keys) {
        for (const locale of locales) {
          if (!file[locale][key]?.trim()) missing.push(`${locale}: ${key}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  test("are written for co-workers, not for developers", () => {
    const technical = /后端|後端|接口|投影|幂等|契约|契約|种子|\bJSON\b|\bbackend\b|\bpayload\b|\bAPIs?\b(?! (key|base URL|密钥|金鑰|基础地址|基礎位址))/i;
    const found = locales.flatMap((locale) =>
      Object.entries(messagesIn(locale))
        .filter(([key, text]) => technical.test(text) && !allowed.has(key))
        .map(([key, text]) => `${locale} ${key}: ${text}`)
    );
    expect(found).toEqual([]);
  });

  test("name every record type the audit filter offers", () => {
    expect(auditRecordTypes.map((type) => `resourceLabel.${type}`).sort()).toEqual(
      Object.keys(resourceMessages.en).sort()
    );
  });
});

// The AI service's own words: whoever sets it up reads them there too.
const allowed = new Set(["ai.apiKey", "ai.baseUrl", "ai.apiKeyHint"]);
