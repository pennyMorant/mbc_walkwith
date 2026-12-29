import { featureDisabled } from "./settings-errors.js";
import type { SettingsRepository } from "./settings.repository.js";

/** The admin-managed switches and the setting each is stored in. */
export const featureSwitchSettingKeys = {
  prayer: "features.prayerEnabled",
  giving: "features.givingEnabled",
  directory: "features.directoryEnabled"
} as const;

export type FeatureSwitch = keyof typeof featureSwitchSettingKeys;

/** Off by default, unlike the feature switches (`AdminRegistrationService`). */
export const adminRegistrationSettingKey = "admin.registrationOpen";

const switchKeys = new Set<string>([
  ...Object.values(featureSwitchSettingKeys),
  adminRegistrationSettingKey
]);

/** Settings that hold only `true` or `false`. */
export function isFeatureSwitchSettingKey(key: string) {
  return switchKeys.has(key);
}

/**
 * The backend's one answer to "is feature X on". Services that own a
 * switched feature's writes ask it before writing; routes do not.
 *
 * A switch is on only when its value is `true`. A switch with no stored row
 * reads its seed default (`true`) through the repository. A stored value
 * that is not a boolean, which the admin API refuses to save, reads as off:
 * a switch someone tried to turn off must not keep taking writes.
 *
 * The setting is read on every call, never cached, so an admin's change
 * applies to the next request on every backend instance.
 */
export class FeatureSwitches {
  constructor(
    private readonly settings: Pick<SettingsRepository, "getByKey">
  ) {}

  async isEnabled(feature: FeatureSwitch) {
    const setting = await this.settings.getByKey(
      featureSwitchSettingKeys[feature]
    );
    return setting?.value === true;
  }

  /** Throws `feature_disabled` (409) when the switch is off. */
  async assertEnabled(feature: FeatureSwitch) {
    if (!(await this.isEnabled(feature))) {
      throw featureDisabled(feature, featureSwitchSettingKeys[feature]);
    }
  }
}
