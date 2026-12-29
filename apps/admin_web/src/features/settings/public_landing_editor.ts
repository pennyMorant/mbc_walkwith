const localizedSections = ["service", "schedule", "people", "gallery"] as const;
const sharedSections = ["hero", "events"] as const;

export type PublicLandingStructuredSection =
  | (typeof localizedSections)[number]
  | (typeof sharedSections)[number];

/**
 * `publicLanding.<section>` is the Simplified Chinese one, the other languages
 * carry their locale: `publicLanding.en.service`. A section that is the same in
 * every language has no locale.
 */
export function publicLandingSettingParts(settingKey: string): {
  section: PublicLandingStructuredSection;
  locale: string | null;
} | null {
  const [, locale, id] =
    /^publicLanding\.(?:(en|es|zh-Hant)\.)?([A-Za-z]+)$/.exec(settingKey) ?? [];
  const localized = localizedSections.find((section) => section === id);
  if (localized) return { section: localized, locale: locale ?? "zh-Hans" };
  const shared = sharedSections.find((section) => section === id);
  return shared && !locale ? { section: shared, locale: null } : null;
}

export function publicLandingStructuredSection(settingKey: string) {
  return publicLandingSettingParts(settingKey)?.section ?? null;
}

export function isPublicLandingStructuredSetting(settingKey: string) {
  return publicLandingStructuredSection(settingKey) !== null;
}

export function createLandingItemId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function cloneLandingSettingValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
