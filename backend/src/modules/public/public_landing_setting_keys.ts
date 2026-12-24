import { supportedLocales, type SupportedLocale } from "@mbc/api-contracts";

export const publicLandingSettingCategory = "public_landing";
export const publicLandingDefaultLocale: SupportedLocale = "zh-Hans";

export const publicLandingSettingIds = [
  "identity",
  "brandAction",
  "navigation",
  "headerActions",
  "mobileActions",
  "hero",
  "mission",
  "service",
  "schedule",
  "people",
  "events",
  "gallery",
  "entrance",
  "app",
  "contact",
  "footerActions"
] as const;

export type PublicLandingSettingId = (typeof publicLandingSettingIds)[number];

export const publicLandingSettingKeys = Object.fromEntries(
  publicLandingSettingIds.map((id) => [
    id,
    publicLandingSettingKey(publicLandingDefaultLocale, id)
  ])
) as Record<PublicLandingSettingId, string>;

export function publicLandingSettingKey(
  locale: SupportedLocale,
  id: PublicLandingSettingId
) {
  if (locale === publicLandingDefaultLocale) {
    return `publicLanding.${id}`;
  }
  return `publicLanding.${locale}.${id}`;
}

export function publicLandingSettingKeyParts(
  key: string
): { locale: SupportedLocale; id: PublicLandingSettingId } | null {
  const baseId = publicLandingSettingIds.find(
    (id) => publicLandingSettingKey(publicLandingDefaultLocale, id) === key
  );
  if (baseId) {
    return { locale: publicLandingDefaultLocale, id: baseId };
  }

  for (const locale of supportedLocales) {
    const id = publicLandingSettingIds.find(
      (sectionId) => publicLandingSettingKey(locale, sectionId) === key
    );
    if (id) {
      return { locale, id };
    }
  }

  return null;
}
