import { supportedLocales, type SupportedLocale } from "@mbc/api-contracts";

export const publicLandingSettingCategory = "public_landing";
export const publicLandingDefaultLocale: SupportedLocale = "zh-Hans";

/** Written in each language: `publicLanding.<locale>.<id>`. */
export const localizedLandingSettingIds = [
  "service",
  "schedule",
  "people",
  "gallery"
] as const;

/** The same in every language: `publicLanding.<id>`. */
export const sharedLandingSettingIds = ["hero", "events"] as const;

export type LocalizedLandingSettingId =
  (typeof localizedLandingSettingIds)[number];
export type SharedLandingSettingId = (typeof sharedLandingSettingIds)[number];
export type PublicLandingSettingId =
  | LocalizedLandingSettingId
  | SharedLandingSettingId;

/** The default language has the key without a locale. */
export function publicLandingSettingKey(
  locale: SupportedLocale,
  id: PublicLandingSettingId
) {
  return locale === publicLandingDefaultLocale
    ? `publicLanding.${id}`
    : `publicLanding.${locale}.${id}`;
}

const settingIdByKey = new Map<string, PublicLandingSettingId>([
  ...sharedLandingSettingIds.map(
    (id) => [publicLandingSettingKey(publicLandingDefaultLocale, id), id] as const
  ),
  ...supportedLocales.flatMap((locale) =>
    localizedLandingSettingIds.map(
      (id) => [publicLandingSettingKey(locale, id), id] as const
    )
  )
]);

export function publicLandingSettingId(
  key: string
): PublicLandingSettingId | null {
  return settingIdByKey.get(key) ?? null;
}

/**
 * A stored landing setting nothing reads: the website's texts were settings
 * once. The row stays as it is, unlisted.
 */
export function isUnusedLandingSettingKey(key: string) {
  return key.startsWith("publicLanding.") && !settingIdByKey.has(key);
}
