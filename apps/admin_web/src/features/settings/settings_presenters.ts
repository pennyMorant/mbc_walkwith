import type { AppSetting } from "@mbc/api-contracts";

type Translate = (key: string) => string;

const orderedCategories = [
  "church",
  "legal",
  "public_landing",
  "app",
  "member",
  "features",
  "ai",
  "sermons"
];

export const baseSettingCategories = [
  "app",
  "church",
  "legal",
  "member",
  "features",
  "public_landing",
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

export function categoryIcon(category: string) {
  if (category === "app") return "mdi-cellphone-cog";
  if (category === "church") return "mdi-church";
  if (category === "legal") return "mdi-file-document-outline";
  if (category === "member") return "mdi-account-group";
  if (category === "public_landing") return "mdi-web";
  if (category === "features") return "mdi-toggle-switch";
  if (category === "sermons") return "mdi-microphone";
  if (category === "ai") return "mdi-robot-outline";
  return "mdi-cog";
}

export function categoryColor(category: string) {
  if (category === "features") return "secondary";
  if (category === "member") return "warning";
  if (category === "legal") return "indigo";
  if (category === "public_landing") return "success";
  if (category === "sermons") return "info";
  return "primary";
}

/**
 * The setting's name in the admin language. The backend label is only a
 * fallback for a key the admin has no copy for yet.
 */
export function settingTitle(setting: AppSetting, t: Translate) {
  const landing = landingSettingParts(setting.key);
  if (landing) {
    const section =
      translated(t, `settings.landingSection.${landing.id}.label`) ??
      setting.label;
    return `${section} · ${t(`locale.${landing.locale}`)}`;
  }
  return translated(t, `settings.keys.${setting.key}.label`) ?? setting.label;
}

export function settingDescription(setting: AppSetting, t: Translate) {
  const landing = landingSettingParts(setting.key);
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

// publicLanding.<section> is the Simplified Chinese page; the other
// languages carry their locale: publicLanding.en.hero.
const landingSettingKeyPattern =
  /^publicLanding\.(?:(en|es|zh-Hant)\.)?([A-Za-z]+)$/;

function landingSettingParts(key: string) {
  const match = landingSettingKeyPattern.exec(key);
  if (!match) {
    return null;
  }
  return { locale: match[1] ?? "zh-Hans", id: match[2]! };
}

function categoryMessageId(category: string) {
  return category === "public_landing" ? "publicLanding" : category;
}

function translated(t: Translate, key: string) {
  const text = t(key);
  return text === key ? undefined : text;
}
