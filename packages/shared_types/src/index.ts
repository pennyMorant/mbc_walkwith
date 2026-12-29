export const contentStatuses = [
  "draft",
  "processing",
  "needs_review",
  "published",
  "archived",
  "failed"
] as const;

export type ContentStatus = (typeof contentStatuses)[number];

export const lifePostStatuses = [
  "draft",
  "needs_review",
  "published",
  "archived"
] as const;

export type LifePostStatus = (typeof lifePostStatuses)[number];

export const lifePostTypes = [
  "weekly_bulletin",
  "sunday",
  "announcement",
  "event",
  "fellowship",
  "group",
  "course",
  "serving",
  "prayer",
  "care",
  "giving"
] as const;

export type LifePostType = (typeof lifePostTypes)[number];

export const visibilityLevels = ["public", "members", "group", "private"] as const;

export type VisibilityLevel = (typeof visibilityLevels)[number];

export const supportedLocales = ["en", "es", "zh-Hans", "zh-Hant"] as const;

export type SupportedLocale = (typeof supportedLocales)[number];

// The supported locale for one BCP 47 language tag, or null for a language
// the App and the Web do not translate. The backend (Accept-Language) and both
// Web apps (browser languages) read tags with it. Tags carry a script and a region in any mix:
// iOS sends `zh-Hans-CN` and `zh-Hant-TW`, older clients `zh-TW` or `zh_CN`.
// A script decides Chinese (`zh-Hans-HK` is Simplified); only a tag without
// one is read by its region.
export function supportedLocaleFromTag(tag: string): SupportedLocale | null {
  const subtags = tag.trim().replace(/_/g, "-").toLowerCase().split("-");
  switch (subtags[0]) {
    case "zh":
      if (subtags.includes("hans")) return "zh-Hans";
      return subtags.includes("hant") ||
        subtags.includes("tw") ||
        subtags.includes("hk") ||
        subtags.includes("mo")
        ? "zh-Hant"
        : "zh-Hans";
    case "es":
      return "es";
    case "en":
      return "en";
    default:
      return null;
  }
}

export const bibleTranslationIds = ["web", "cuvs", "cuvt"] as const;

export type BibleTranslationId = (typeof bibleTranslationIds)[number];

export const adminRoles = [
  "owner",
  "admin",
  "pastor",
  "content_editor",
  "finance",
  "viewer"
] as const;

export type AdminRole = (typeof adminRoles)[number];

/** "pending": registered on the sign-in page and not approved by an owner. */
export const adminUserStatuses = ["active", "disabled", "pending"] as const;

export type AdminUserStatus = (typeof adminUserStatuses)[number];
