import {
  settingCompletenessCheckSchema,
  type AppSetting,
  type SettingCompletenessItem
} from "@mbc/api-contracts";
import { afterAll, describe, expect, test } from "bun:test";

import { settingsMessages } from "../src/core/i18n/settings_messages";
import {
  completenessItemAction,
  completenessItemLabel,
  completenessProgress,
  completenessRowHint,
  completenessRowTitle,
  completenessSurfaceLabels,
  missingCompletenessRows
} from "../src/features/settings/settings_completeness_presenters";
import {
  categoryTitle,
  settingDescription,
  settingTitle
} from "../src/features/settings/settings_presenters";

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

const locales = ["en", "es", "zh-Hans", "zh-Hant"] as const;

// The keys the backend seeds (backend/src/modules/settings/settings_seed_data.ts),
// without the internal ones it never lists,
// and the per-language public website sections.
const seededKeys = [
  "church.name",
  "church.timezone",
  "church.about",
  "church.address",
  "church.mapUrl",
  "church.contactPhone",
  "church.contactEmail",
  "church.taxId",
  "app.defaultLocale",
  "app.appStoreUrl",
  "app.googlePlayUrl",
  "social.youtubeUrl",
  "social.facebookUrl",
  "social.instagramUrl",
  "social.wechatId",
  "features.prayerEnabled",
  "features.givingEnabled",
  "admin.registrationOpen",
  "member.registrationMode",
  "member.requireEmailVerification",
  "member.requireAdminApproval",
  "member.registrationHelpText",
  "legal.privacyPolicyUrl",
  "legal.termsOfUseUrl"
];
const landingKeys = [
  "publicLanding.hero",
  "publicLanding.events",
  ...["service", "schedule", "people", "gallery"].flatMap((id) => [
    `publicLanding.${id}`,
    `publicLanding.en.${id}`,
    `publicLanding.es.${id}`,
    `publicLanding.zh-Hant.${id}`
  ])
];

function setting(key: string): AppSetting {
  return {
    key,
    category: key.split(".")[0]!,
    label: "Backend label",
    description: "Backend description.",
    value: "",
    updatedAt: "2026-01-01T00:00:00.000Z"
  };
}

describe("settings labels", () => {
  test("name and describe every setting in the admin language", () => {
    const { setLocale, t } = useI18n();
    const titles = new Map<string, string>();
    for (const locale of locales) {
      setLocale(locale);
      for (const key of [...seededKeys, ...landingKeys]) {
        const title = settingTitle(setting(key), t);
        const description = settingDescription(setting(key), t);
        expect(title).not.toBe("Backend label");
        expect(description).not.toBe("Backend description.");
        expect(description).not.toContain("{language}");
        if (locale.startsWith("zh")) {
          expect(title).toMatch(/[\u4e00-\u9fff]/);
        }
        titles.set(`${locale}:${key}`, title);
      }
    }
    // Traditional Chinese has its own copy, not the Simplified text.
    expect(titles.get("zh-Hant:church.address")).toBe("教會地址");
    expect(titles.get("zh-Hans:church.address")).toBe("教会地址");
    expect(titles.get("es:church.name")).toBe("Nombre de la iglesia");
    expect(titles.get("en:publicLanding.en.service")).toBe("Service times · English");
    expect(titles.get("zh-Hans:publicLanding.service")).toBe("聚会时间 · 简体中文");
    // One for every language.
    expect(titles.get("zh-Hans:publicLanding.hero")).toBe("首屏图片");
  });

  test("title every category, including AI", () => {
    const { setLocale, t } = useI18n();
    for (const locale of locales) {
      setLocale(locale);
      for (const category of ["church", "legal", "public_landing", "ai"]) {
        expect(categoryTitle(category, t)).not.toBe(category);
      }
    }
    setLocale("zh-Hans");
    expect(categoryTitle("public_landing", t)).toBe("公开网站");
  });

  test("has the same settings copy in every locale", () => {
    const keys = (locale: (typeof locales)[number]) =>
      Object.keys(settingsMessages[locale]).sort();
    for (const locale of locales) {
      expect(keys(locale)).toEqual(keys("en"));
    }
  });
});

describe("settings completeness copy", () => {
  test("covers every check in every locale", () => {
    for (const locale of locales) {
      for (const check of settingCompletenessCheckSchema.options) {
        expect(
          settingsMessages[locale][`settings.completeness.check.${check}`]
        ).toBeTruthy();
        expect(
          settingsMessages[locale][`settings.completeness.hint.${check}`]
        ).toBeTruthy();
      }
    }
  });

  test("lists one row per missing fact, with a button for each empty language", () => {
    const { setLocale, t } = useI18n();
    setLocale("zh-Hans");
    const service = (locale: "zh-Hans" | "en", complete: boolean) =>
      ({
        check: "service_time",
        locale,
        surfaces: ["public_web"],
        complete,
        setting: setting(`publicLanding.${locale === "en" ? "en." : ""}service`)
      }) satisfies SettingCompletenessItem;
    const items: SettingCompletenessItem[] = [
      service("zh-Hans", true),
      service("en", false),
      {
        check: "church_address",
        locale: null,
        surfaces: ["app", "public_web"],
        complete: false,
        setting: setting("church.address")
      },
      {
        check: "church_about",
        locale: null,
        surfaces: ["app"],
        complete: true,
        setting: setting("church.about")
      }
    ];
    const rows = missingCompletenessRows(items);
    expect(rows.map((row) => row.check)).toEqual([
      "service_time",
      "church_address"
    ]);
    expect(completenessProgress(items, t)).toBe("已填写 1/3");
    expect(completenessRowTitle(rows[0]!, t)).toBe("聚会时间");
    expect(rows[0]!.missing.map((item) => completenessItemAction(item, t)))
      .toEqual(["英文"]);
    expect(completenessItemLabel(rows[0]!.missing[0]!, t)).toBe(
      "去填写聚会时间 · 英文"
    );
    expect(completenessItemAction(rows[1]!.missing[0]!, t)).toBe("去填写");
    expect(completenessRowHint(rows[1]!, t)).toContain("首屏");
    expect(completenessSurfaceLabels(rows[1]!, t)).toEqual(["公开网站", "App"]);
  });
});
