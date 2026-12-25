import {
  publicLandingServiceSettingSchema,
  supportedLocales,
  type AppSetting,
  type SettingCompletenessCheck,
  type SettingCompletenessItem,
  type SettingSurface,
  type SupportedLocale
} from "@mbc/api-contracts";

import { publicLandingSettingKey } from "./public_landing/public_landing_setting_keys.js";
import { churchContactSettingKeys } from "./church_contact_settings.js";

type SettingLookup = (key: string) => Promise<AppSetting | null>;

type CompletenessCheck = {
  check: SettingCompletenessCheck;
  locale: SupportedLocale | null;
  surfaces: SettingSurface[];
  /** The setting the admin fills in. */
  settingKey: string;
  /** Other settings that also satisfy the check (phone or email). */
  alternativeKeys?: string[];
  isFilled: (setting: AppSetting) => boolean;
};

const bothSurfaces: SettingSurface[] = ["public_web", "app"];

// Simplified Chinese is the site's source language; the others follow in
// the order the site lists them.
const serviceTimeLocales: SupportedLocale[] = [
  "zh-Hans",
  ...supportedLocales.filter((locale) => locale !== "zh-Hans")
];

const checks: CompletenessCheck[] = [
  ...serviceTimeLocales.map(
    (locale): CompletenessCheck => ({
      check: "service_time",
      locale,
      surfaces: ["public_web"],
      settingKey: publicLandingSettingKey(locale, "service"),
      isFilled: hasServiceTime
    })
  ),
  churchCheck("church_address", churchContactSettingKeys.address, bothSurfaces),
  churchCheck("church_map_url", churchContactSettingKeys.mapUrl, bothSurfaces),
  {
    ...churchCheck("church_contact", churchContactSettingKeys.phone, bothSurfaces),
    alternativeKeys: [churchContactSettingKeys.email]
  },
  churchCheck("church_about", "church.about", ["app"]),
  churchCheck("privacy_policy", "legal.privacyPolicyUrl", ["app"]),
  churchCheck("terms_of_use", "legal.termsOfUseUrl", ["app"])
];

/**
 * What the public site and the App still lack, read from the same settings
 * they read: the service time in each language, the church's address, map
 * link and a phone or email, the About text, and the legal links.
 */
export async function settingsCompleteness(
  getByKey: SettingLookup
): Promise<SettingCompletenessItem[]> {
  const keys = new Set(
    checks.flatMap((check) => [check.settingKey, ...(check.alternativeKeys ?? [])])
  );
  const settings = new Map(
    await Promise.all(
      [...keys].map(async (key) => [key, await getByKey(key)] as const)
    )
  );
  return checks.flatMap((check) => {
    const setting = settings.get(check.settingKey);
    if (!setting) {
      return [];
    }
    const filled = [check.settingKey, ...(check.alternativeKeys ?? [])].some(
      (key) => {
        const candidate = settings.get(key);
        return candidate ? check.isFilled(candidate) : false;
      }
    );
    return [
      {
        check: check.check,
        locale: check.locale,
        surfaces: check.surfaces,
        complete: filled,
        setting
      }
    ];
  });
}

function churchCheck(
  check: SettingCompletenessCheck,
  settingKey: string,
  surfaces: SettingSurface[]
): CompletenessCheck {
  return { check, locale: null, surfaces, settingKey, isFilled: hasText };
}

function hasText(setting: AppSetting) {
  return typeof setting.value === "string" && setting.value.trim() !== "";
}

function hasServiceTime(setting: AppSetting) {
  const parsed = publicLandingServiceSettingSchema.safeParse(setting.value);
  return (
    parsed.success &&
    parsed.data.facts.some((fact) => fact.label.trim() !== "")
  );
}
