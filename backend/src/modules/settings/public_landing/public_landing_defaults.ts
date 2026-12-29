import {
  supportedLocales,
  type AppSetting,
  type SupportedLocale
} from "@mbc/api-contracts";

import {
  localizedLandingSettingIds,
  publicLandingDefaultLocale,
  publicLandingSettingCategory,
  publicLandingSettingKey,
  sharedLandingSettingIds,
  type PublicLandingSettingId
} from "./public_landing_setting_keys.js";

export const publicLandingDefaultUpdatedAt = "2026-06-25T00:00:00.000Z";

const emptyValues: Record<PublicLandingSettingId, unknown> = {
  hero: { imageMediaId: null },
  service: { imageMediaId: null, facts: [] },
  schedule: { items: [] },
  people: { items: [] },
  events: { maxItems: 6 },
  gallery: { items: [] }
};

const labels: Record<PublicLandingSettingId, string> = {
  hero: "官网首屏图片",
  service: "聚会时间",
  schedule: "教会固定日程",
  people: "牧者与同工介绍",
  events: "近期活动显示数量",
  gallery: "教会照片展示"
};

const localeLabels: Record<SupportedLocale, string> = {
  en: "English",
  es: "Español",
  "zh-Hans": "简体中文",
  "zh-Hant": "繁體中文"
};

export const publicLandingDefaultSettings: AppSetting[] = [
  ...sharedLandingSettingIds.map((id) =>
    setting(publicLandingDefaultLocale, id, labels[id])
  ),
  ...supportedLocales.flatMap((locale) =>
    localizedLandingSettingIds.map((id) =>
      setting(locale, id, `${labels[id]} (${localeLabels[locale]})`)
    )
  )
];

function setting(
  locale: SupportedLocale,
  id: PublicLandingSettingId,
  label: string
): AppSetting {
  return {
    key: publicLandingSettingKey(locale, id),
    category: publicLandingSettingCategory,
    label,
    description: "官网从 /v1/public/landing 读取。",
    value: emptyValues[id],
    updatedAt: publicLandingDefaultUpdatedAt
  };
}
