import { z } from "zod";

import { settingValueInvalid } from "./settings-errors.js";

/** The App's store pages, entered once for every language of the site. */
export const appStoreSettingKeys = {
  appStoreUrl: "app.appStoreUrl",
  googlePlayUrl: "app.googlePlayUrl"
} as const;

/** The church's social accounts in the site's footer. */
export const socialSettingKeys = {
  youtubeUrl: "social.youtubeUrl",
  facebookUrl: "social.facebookUrl",
  instagramUrl: "social.instagramUrl",
  wechatId: "social.wechatId"
} as const;

/** Empty, or an https link of that service: a wrong paste shows at once. */
function linkOf(host: string) {
  return z.union([
    z.literal(""),
    z
      .string()
      .max(500)
      .url()
      .refine((value) => isLinkOf(value, host), {
        message: `The link starts with https:// and leads to ${host}.`
      })
  ]);
}

function isLinkOf(value: string, host: string) {
  // The url() check beside this one reports what is no address at all.
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return (
    url.protocol === "https:" &&
    (url.hostname === host || url.hostname.endsWith(`.${host}`))
  );
}

const siteLinkSchemas = new Map<string, z.ZodType<string>>([
  [appStoreSettingKeys.appStoreUrl, linkOf("apps.apple.com")],
  [appStoreSettingKeys.googlePlayUrl, linkOf("play.google.com")],
  [socialSettingKeys.youtubeUrl, linkOf("youtube.com")],
  [socialSettingKeys.facebookUrl, linkOf("facebook.com")],
  [socialSettingKeys.instagramUrl, linkOf("instagram.com")],
  [socialSettingKeys.wechatId, z.string().max(80)]
]);

export type SiteLinkSettingParseResult =
  | { handled: false }
  | { handled: true; value: string };

/** Trims and checks a store link or social account before it is stored. */
export function parseSiteLinkSettingValue(
  key: string,
  value: unknown
): SiteLinkSettingParseResult {
  const schema = siteLinkSchemas.get(key);
  if (!schema) {
    return { handled: false };
  }
  const parsed = schema.safeParse(
    typeof value === "string" ? value.trim() : value
  );
  if (!parsed.success) {
    throw settingValueInvalid(key, parsed.error.flatten());
  }
  return { handled: true, value: parsed.data };
}
