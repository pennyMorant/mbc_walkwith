import type {
  AppSetting,
  AppSettingListQuery,
  AppSettingUpdateRequest
} from "@mbc/api-contracts";

import { parsePublicLandingSettingValue } from "./public_landing/public_landing_setting_schemas.js";
import { publicLandingMediaReferences } from "./public_landing/public_landing_media_references.js";
import { publicLandingSettingKeyParts } from "./public_landing/public_landing_setting_keys.js";
import type { MediaReferenceValidator } from "../media/media_reference.validator.js";
import { parseChurchContactSettingValue } from "./church_contact_settings.js";
import { isFeatureSwitchSettingKey } from "./feature_switches.js";
import { settingValueInvalid } from "./settings-errors.js";
import { settingsCompleteness } from "./settings_completeness.js";
import type { SettingsRepository } from "./settings.repository.js";

export class SettingsService {
  constructor(
    private readonly repository: SettingsRepository,
    private readonly mediaReferenceValidator: MediaReferenceValidator
  ) {}

  list(query: AppSettingListQuery) {
    return this.repository.list(query);
  }

  async listPublic(query: AppSettingListQuery) {
    const settings = (
      await Promise.all(
        publicSettingKeys.map((key) => this.repository.getByKey(key))
      )
    ).filter(isAppSetting);
    return settings
      .filter((setting) => settingMatchesPublicQuery(setting, query))
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(0, query.limit);
  }

  getByKey(key: string) {
    return this.repository.getByKey(key);
  }

  /** What the public site and the App still lack (admin Settings panel). */
  completeness() {
    return settingsCompleteness((key) => this.repository.getByKey(key));
  }

  async update(key: string, input: AppSettingUpdateRequest) {
    if (key === "church.timezone") {
      return this.repository.update(key, {
        ...input,
        value: parseTimeZone(input.value)
      });
    }
    if (isFeatureSwitchSettingKey(key) && typeof input.value !== "boolean") {
      throw settingValueInvalid(key, {
        formErrors: ["A feature switch must be true or false."]
      });
    }
    const churchContactValue = parseChurchContactSettingValue(key, input.value);
    if (churchContactValue.handled) {
      return this.repository.update(key, {
        ...input,
        value: churchContactValue.value
      });
    }
    const publicLandingValue = parsePublicLandingSettingValue(key, input.value);
    if (publicLandingValue.handled) {
      const parts = publicLandingSettingKeyParts(key);
      if (parts) {
        const mediaIds = new Set(
          publicLandingMediaReferences(parts.id, publicLandingValue.value).map(
            (reference) => reference.mediaId
          )
        );
        await Promise.all(
          [...mediaIds].map((mediaId) =>
            this.mediaReferenceValidator.assertPublicImageReference(mediaId)
          )
        );
      }
      return this.repository.update(key, {
        ...input,
        value: publicLandingValue.value
      });
    }

    return this.repository.update(key, input);
  }
}

function parseTimeZone(value: unknown) {
  if (typeof value !== "string" || !value.trim()) {
    throw settingValueInvalid("church.timezone", {
      formErrors: ["Timezone must be a non-empty IANA timezone name."]
    });
  }
  const timeZone = value.trim();
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date(0));
  } catch {
    throw settingValueInvalid("church.timezone", {
      formErrors: ["Timezone must be a valid IANA timezone name."]
    });
  }
  return timeZone;
}

const publicSettingKeys = [
  "church.name",
  "church.timezone",
  "church.about",
  "church.address",
  "church.mapUrl",
  "church.contactPhone",
  "church.contactEmail",
  "app.defaultLocale",
  "features.prayerEnabled",
  "features.givingEnabled",
  "member.registrationMode",
  "member.requireEmailVerification",
  "member.requireAdminApproval",
  "member.registrationHelpText",
  "legal.privacyPolicyUrl",
  "legal.termsOfUseUrl"
];

function isAppSetting(setting: AppSetting | null): setting is AppSetting {
  return setting !== null;
}

function settingMatchesPublicQuery(
  setting: AppSetting,
  query: AppSettingListQuery
) {
  if (query.category && setting.category !== query.category) {
    return false;
  }
  const normalizedQuery = query.query?.trim().toLowerCase();
  if (!normalizedQuery) {
    return true;
  }
  return [setting.key, setting.category, setting.label, setting.description]
    .join(" ")
    .toLowerCase()
    .includes(normalizedQuery);
}
