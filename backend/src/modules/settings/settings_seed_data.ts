import type { AppSetting } from "@mbc/api-contracts";

import { publicLandingDefaultSettings } from "./public_landing/public_landing_defaults.js";
import {
  aiRuntimeSettingKey,
  androidTestAppSettingKey
} from "./internal_settings.js";
import { appStoreSettingKeys, socialSettingKeys } from "./site_link_settings.js";

export const seedSettings: AppSetting[] = [
  {
    key: "church.name",
    category: "church",
    label: "Church name",
    description: "Display name used by app and admin surfaces.",
    value: "Example Church",
    updatedAt: "2026-05-01T18:00:00.000Z"
  },
  {
    key: "church.timezone",
    category: "church",
    label: "Church timezone",
    description: "Default timezone for schedules and reporting.",
    value: "America/Los_Angeles",
    updatedAt: "2026-05-01T18:00:00.000Z"
  },
  {
    key: "church.about",
    category: "church",
    label: "About church",
    description: "Short church description shown in the App About card.",
    value: "",
    updatedAt: "2026-05-01T18:00:00.000Z"
  },
  {
    key: "church.address",
    category: "church",
    label: "Church address",
    description:
      "Church address shown in the App About card and on the public website.",
    value: "",
    updatedAt: "2026-05-01T18:00:00.000Z"
  },
  {
    key: "church.mapUrl",
    category: "church",
    label: "Map URL",
    description:
      "Map link opened from the App About card and the public website.",
    value: "",
    updatedAt: "2026-05-01T18:00:00.000Z"
  },
  {
    key: "church.contactPhone",
    category: "church",
    label: "Church phone",
    description:
      "Phone number shown in the App About card and on the public website.",
    value: "",
    updatedAt: "2026-05-01T18:00:00.000Z"
  },
  {
    key: "church.contactEmail",
    category: "church",
    label: "Church email",
    description:
      "Email address shown in the App About card and on the public website.",
    value: "",
    updatedAt: "2026-05-01T18:00:00.000Z"
  },
  {
    key: "church.taxId",
    category: "church",
    label: "Church tax ID (EIN)",
    description:
      "Employer identification number printed on donation receipts.",
    value: "",
    updatedAt: "2026-05-01T18:00:00.000Z"
  },
  {
    key: "app.defaultLocale",
    category: "app",
    label: "Default locale",
    description: "Fallback locale for member-facing app copy.",
    value: "system",
    updatedAt: "2026-05-01T18:00:00.000Z"
  },
  {
    key: appStoreSettingKeys.appStoreUrl,
    category: "app",
    label: "App Store link",
    description: "The App on the App Store. Its button shows on the public site when set.",
    value: "",
    updatedAt: "2026-12-29T00:00:00.000Z"
  },
  {
    key: appStoreSettingKeys.googlePlayUrl,
    category: "app",
    label: "Google Play link",
    description: "The App on Google Play. Its button replaces the Android test version on the public site.",
    value: "",
    updatedAt: "2026-12-29T00:00:00.000Z"
  },
  {
    key: androidTestAppSettingKey,
    category: "app",
    label: "Android test version",
    description: "The published Android test version: its version, size and address.",
    value: null,
    updatedAt: "2026-12-29T00:00:00.000Z"
  },
  {
    key: socialSettingKeys.youtubeUrl,
    category: "social",
    label: "YouTube",
    description: "The church on YouTube, in the footer of the public site.",
    value: "",
    updatedAt: "2026-12-29T00:00:00.000Z"
  },
  {
    key: socialSettingKeys.facebookUrl,
    category: "social",
    label: "Facebook",
    description: "The church on Facebook, in the footer of the public site.",
    value: "",
    updatedAt: "2026-12-29T00:00:00.000Z"
  },
  {
    key: socialSettingKeys.instagramUrl,
    category: "social",
    label: "Instagram",
    description: "The church on Instagram, in the footer of the public site.",
    value: "",
    updatedAt: "2026-12-29T00:00:00.000Z"
  },
  {
    key: socialSettingKeys.wechatId,
    category: "social",
    label: "WeChat",
    description: "The WeChat account name to search for, in the footer of the public site.",
    value: "",
    updatedAt: "2026-12-29T00:00:00.000Z"
  },
  {
    key: aiRuntimeSettingKey,
    category: "ai",
    label: "AI runtime configuration",
    description: "Encrypted provider credentials and enabled model policy.",
    value: null,
    updatedAt: "2026-08-10T00:00:00.000Z"
  },
  {
    key: "features.prayerEnabled",
    category: "features",
    label: "Prayer enabled",
    description:
      "Turns prayer submission on or off: off hides it in the App and the API refuses new requests.",
    value: true,
    updatedAt: "2026-05-01T18:00:00.000Z"
  },
  {
    key: "features.givingEnabled",
    category: "features",
    label: "Giving enabled",
    description:
      "Turns giving on the public website on or off. Members keep their giving records in the App.",
    value: true,
    updatedAt: "2026-05-01T18:00:00.000Z"
  },
  {
    key: "features.directoryEnabled",
    category: "features",
    label: "Church directory enabled",
    description:
      "Turns the church directory in the App on or off. Co-workers can always edit it.",
    value: true,
    updatedAt: "2026-12-27T00:00:00.000Z"
  },
  {
    key: "admin.registrationOpen",
    category: "admin",
    label: "Co-worker registration",
    description:
      "Shows Register on the admin sign-in page. An owner approves each account before it works.",
    value: false,
    updatedAt: "2026-12-29T00:00:00.000Z"
  },
  {
    key: "member.registrationMode",
    category: "member",
    label: "Member registration mode",
    description: "Controls whether members can register from the App.",
    value: "open",
    updatedAt: "2026-05-01T18:00:00.000Z"
  },
  {
    key: "member.requireEmailVerification",
    category: "member",
    label: "Require email verification",
    description: "Controls whether App registration must verify email first.",
    value: true,
    updatedAt: "2026-05-01T18:00:00.000Z"
  },
  {
    key: "member.requireAdminApproval",
    category: "member",
    label: "Require admin approval",
    description: "Controls whether newly registered members wait for review. Every member reads the church directory.",
    value: true,
    updatedAt: "2026-05-01T18:00:00.000Z"
  },
  {
    key: "member.registrationHelpText",
    category: "member",
    label: "Registration help text",
    description: "Optional note shown near member registration surfaces.",
    value: "",
    updatedAt: "2026-05-01T18:00:00.000Z"
  },
  {
    key: "legal.privacyPolicyUrl",
    category: "legal",
    label: "Privacy policy URL",
    description: "External privacy policy link shown in the App About card.",
    value: "",
    updatedAt: "2026-05-01T18:00:00.000Z"
  },
  {
    key: "legal.termsOfUseUrl",
    category: "legal",
    label: "Terms of use URL",
    description: "External terms link shown in the App About card.",
    value: "",
    updatedAt: "2026-05-01T18:00:00.000Z"
  },
  ...publicLandingDefaultSettings
];

export const seedSettingByKey = new Map(
  seedSettings.map((setting) => [setting.key, setting])
);
