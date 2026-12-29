import type { AppSetting } from "@mbc/api-contracts";

import { publicLandingSettingParts } from "./public_landing_editor";

type Translate = (key: string) => string;

const orderedCategories = [
  "church",
  "legal",
  "public_landing",
  "social",
  "app",
  "admin",
  "member",
  "features",
  "ai",
  "sermons"
];

export const baseSettingCategories = [
  "app",
  "church",
  "legal",
  "admin",
  "member",
  "features",
  "public_landing",
  "social",
  "ai",
  "sermons"
];

export function categorySort(category: string) {
  return orderedCategories.indexOf(category) >= 0
    ? orderedCategories.indexOf(category)
    : 99;
}

export function categoryTitle(category: string, t: Translate) {
  return (
    translated(t, `settings.categories.${categoryMessageId(category)}.title`) ??
    category
  );
}

export function categoryDescription(category: string, t: Translate) {
  return (
    translated(
      t,
      `settings.categories.${categoryMessageId(category)}.description`
    ) ?? ""
  );
}

/**
 * The setting's name in the admin language. The backend label is only a
 * fallback for a key the admin has no copy for yet.
 */
export function settingTitle(setting: AppSetting, t: Translate) {
  const landing = publicLandingSettingParts(setting.key);
  if (landing) {
    const section =
      translated(t, `settings.landingSection.${landing.section}.label`) ??
      setting.label;
    return landing.locale
      ? `${section} · ${t(`locale.${landing.locale}`)}`
      : section;
  }
  return translated(t, `settings.keys.${setting.key}.label`) ?? setting.label;
}

export function settingDescription(setting: AppSetting, t: Translate) {
  const landing = publicLandingSettingParts(setting.key);
  if (landing && !landing.locale) {
    return t("settings.landingSection.sharedDescription");
  }
  if (landing) {
    return t("settings.landingSection.description").replace(
      "{language}",
      t(`locale.${landing.locale}`)
    );
  }
  return (
    translated(t, `settings.keys.${setting.key}.description`) ??
    setting.description
  );
}

function categoryMessageId(category: string) {
  return category === "public_landing" ? "publicLanding" : category;
}

function translated(t: Translate, key: string) {
  const text = t(key);
  return text === key ? undefined : text;
}
