import {
  publicLandingContentSchema,
  supportedLocales,
  type AppSetting,
  type PublicLandingResponse,
  type SupportedLocale
} from "@mbc/api-contracts";

import { publicLandingEnText } from "./public_landing_defaults_en.js";
import { publicLandingEsText } from "./public_landing_defaults_es.js";
import { publicLandingZhHansDefaults } from "./public_landing_defaults_zh_hans.js";
import { publicLandingZhHantText } from "./public_landing_defaults_zh_hant.js";
import { localizePublicLandingContent } from "./public_landing_localization.js";
import {
  publicLandingDefaultLocale,
  publicLandingSettingCategory,
  publicLandingSettingIds,
  publicLandingSettingKey,
  type PublicLandingSettingId
} from "./public_landing_setting_keys.js";

const defaultUpdatedAt = "2026-06-25T00:00:00.000Z";

const zhHansDefaultContent = publicLandingContentSchema.parse({
  ...publicLandingZhHansDefaults,
  updatedAt: defaultUpdatedAt
});

const zhHantDefaultContent = localizePublicLandingContent(
  zhHansDefaultContent,
  "zh-Hant",
  publicLandingZhHantText
);

const enDefaultContent = localizePublicLandingContent(
  zhHansDefaultContent,
  "en",
  publicLandingEnText
);

const esDefaultContent = localizePublicLandingContent(
  zhHansDefaultContent,
  "es",
  publicLandingEsText
);

export const publicLandingDefaultContentByLocale = {
  en: enDefaultContent,
  es: esDefaultContent,
  "zh-Hans": zhHansDefaultContent,
  "zh-Hant": zhHantDefaultContent
} satisfies Record<SupportedLocale, PublicLandingResponse>;

export const publicLandingDefaultContent =
  publicLandingDefaultContentByLocale[publicLandingDefaultLocale];

export const publicLandingDefaultSettings: AppSetting[] = supportedLocales.flatMap(
  (locale) =>
    publicLandingSettingIds.map((id) =>
      setting(locale, id, defaultSettingValue(locale, id))
    )
);

function defaultSettingValue(
  locale: SupportedLocale,
  id: PublicLandingSettingId
) {
  const section = publicLandingDefaultContentByLocale[locale][id];
  if (id === "hero") {
    const { imageUrl: _imageUrl, ...setting } =
      section as PublicLandingResponse["hero"];
    return setting;
  }
  if (id === "service") {
    const {
      imageUrl: _imageUrl,
      actions: _actions,
      ...setting
    } = section as PublicLandingResponse["service"];
    return setting;
  }
  if (id === "contact") {
    const { address: _address, ...setting } =
      section as PublicLandingResponse["contact"];
    return setting;
  }
  if (id === "people") {
    const people = section as PublicLandingResponse["people"];
    return {
      ...people,
      items: people.items.map(({ imageUrl: _imageUrl, ...person }) => person)
    };
  }
  if (id === "gallery") {
    const gallery = section as PublicLandingResponse["gallery"];
    return {
      ...gallery,
      items: gallery.items.map(({ imageUrl: _imageUrl, ...item }) => item)
    };
  }
  if (id !== "events") {
    return section;
  }
  const { items: _items, ...config } =
    publicLandingDefaultContentByLocale[locale].events;
  return config;
}

function setting(
  locale: SupportedLocale,
  id: PublicLandingSettingId,
  value: unknown
): AppSetting {
  return {
    key: publicLandingSettingKey(locale, id),
    category: publicLandingSettingCategory,
    label: `${sectionLabel(id)} (${localeLabel(locale)})`,
    description:
      "公开官网使用的后端配置。修改后会影响 /v1/public/landing 对应语言返回的数据。",
    value,
    updatedAt: defaultUpdatedAt
  };
}

function sectionLabel(id: PublicLandingSettingId) {
  return {
    identity: "官网身份与 Logo",
    brandAction: "官网品牌点击行为",
    navigation: "官网顶部导航",
    headerActions: "官网顶部按钮",
    mobileActions: "手机版官网底部快捷入口",
    hero: "官网首屏内容",
    mission: "教会宗旨区块",
    service: "聚会时间与欢迎",
    schedule: "教会固定日程",
    people: "牧者与同工介绍",
    events: "近期活动区块",
    gallery: "教会照片展示",
    entrance: "新朋友和公开入口",
    app: "App 下载与引导入口",
    contact: "页脚与社交媒体",
    footerActions: "页脚行动入口"
  }[id];
}

function localeLabel(locale: SupportedLocale) {
  return {
    en: "English",
    es: "Español",
    "zh-Hans": "简体中文",
    "zh-Hant": "繁體中文"
  }[locale];
}
