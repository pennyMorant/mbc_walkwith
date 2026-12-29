import type {
  AppSetting,
  AppSettingListQuery,
  AppSettingUpdateRequest
} from "@mbc/api-contracts";

import { matchesSearch } from "../../shared/text/search_text.js";
import { parsePublicLandingSettingValue } from "./public_landing/public_landing_setting_schemas.js";
import { publicLandingMediaReferences } from "./public_landing/public_landing_media_references.js";
import { isUnusedLandingSettingKey } from "./public_landing/public_landing_setting_keys.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import type { MediaReferenceValidator } from "../media/media_reference.validator.js";
import { parseChurchContactSettingValue } from "./church_contact_settings.js";
import { isFeatureSwitchSettingKey } from "./feature_switches.js";
import { isInternalSettingKey } from "./internal_settings.js";
import { settingValueInvalid } from "./settings-errors.js";
import { parseSiteLinkSettingValue } from "./site_link_settings.js";
import { settingsCompleteness } from "./settings_completeness.js";
import type {
  SettingChange,
  SettingsRepository
} from "./settings.repository.js";
import { settingUpdateAudit } from "./settings_audit.js";

export class SettingsService {
  constructor(
    private readonly repository: SettingsRepository,
    private readonly mediaReferenceValidator: MediaReferenceValidator
  ) {}

  /** Without the settings a module keeps for itself, or nothing reads. */
  async list(query: AppSettingListQuery) {
    const settings = await this.repository.list(query);
    return settings.filter((setting) => isSettingKeyInUse(setting.key));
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

  /** An admin's change, audited as `setting.update` in its transaction. */
  updateByAdmin(
    key: string,
    input: AppSettingUpdateRequest,
    actorUserId: string | null
  ) {
    return this.update(key, input, (change) =>
      settingUpdateAudit(actorUserId, change)
    );
  }

  /**
   * Checks and stores a value. audit builds the row recorded in the same
   * transaction. Null when there is no such setting, nothing reads it any
   * more, or a module keeps it for itself.
   */
  async update(
    key: string,
    input: AppSettingUpdateRequest,
    audit?: AuditLogBuilder<SettingChange>
  ) {
    if (!isSettingKeyInUse(key)) {
      return null;
    }
    return this.repository.update(
      key,
      { ...input, value: await this.checkedValue(key, input.value) },
      audit
    );
  }

  private async checkedValue(key: string, value: unknown): Promise<unknown> {
    if (key === "church.timezone") {
      return parseTimeZone(value);
    }
    if (isFeatureSwitchSettingKey(key) && typeof value !== "boolean") {
      throw settingValueInvalid(key, {
        formErrors: ["A feature switch must be true or false."]
      });
    }
    const churchContactValue = parseChurchContactSettingValue(key, value);
    if (churchContactValue.handled) {
      return churchContactValue.value;
    }
    const siteLinkValue = parseSiteLinkSettingValue(key, value);
    if (siteLinkValue.handled) {
      return siteLinkValue.value;
    }
    const publicLandingValue = parsePublicLandingSettingValue(key, value);
    if (publicLandingValue.handled) {
      const mediaIds = new Set(
        publicLandingMediaReferences(
          publicLandingValue.id,
          publicLandingValue.value
        ).map((reference) => reference.mediaId)
      );
      await Promise.all(
        [...mediaIds].map((mediaId) =>
          this.mediaReferenceValidator.assertPublicImageReference(mediaId)
        )
      );
      return publicLandingValue.value;
    }

    return value;
  }
}

function isSettingKeyInUse(key: string) {
  return !isInternalSettingKey(key) && !isUnusedLandingSettingKey(key);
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
  "features.directoryEnabled",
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
  return matchesSearch(
    [setting.key, setting.category, setting.label, setting.description],
    query.query
  );
}
