import type {
  PublicAppDownloads,
  PublicSocialAccounts
} from "@mbc/api-contracts";

import { offeredAndroidApp } from "../app-releases/android_app_record.js";
import { androidTestAppSettingKey } from "../settings/internal_settings.js";
import type { SettingsService } from "../settings/settings.service.js";
import {
  appStoreSettingKeys,
  socialSettingKeys
} from "../settings/site_link_settings.js";

type Settings = Pick<SettingsService, "getByKey">;

/** The test version steps back once the App is on Google Play. */
export async function getPublicAppDownloads(
  settings: Settings
): Promise<PublicAppDownloads> {
  const [appStoreUrl, googlePlayUrl, androidTest] = await Promise.all([
    settingText(settings, appStoreSettingKeys.appStoreUrl),
    settingText(settings, appStoreSettingKeys.googlePlayUrl),
    settings.getByKey(androidTestAppSettingKey)
  ]);
  return {
    appStoreUrl,
    googlePlayUrl,
    androidTest: googlePlayUrl ? null : offeredAndroidApp(androidTest?.value)
  };
}

export async function getPublicSocialAccounts(
  settings: Settings
): Promise<PublicSocialAccounts> {
  const [youtubeUrl, facebookUrl, instagramUrl, wechatId] = await Promise.all([
    settingText(settings, socialSettingKeys.youtubeUrl),
    settingText(settings, socialSettingKeys.facebookUrl),
    settingText(settings, socialSettingKeys.instagramUrl),
    settingText(settings, socialSettingKeys.wechatId)
  ]);
  return { youtubeUrl, facebookUrl, instagramUrl, wechatId };
}

async function settingText(settings: Settings, key: string) {
  const value = (await settings.getByKey(key))?.value;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
