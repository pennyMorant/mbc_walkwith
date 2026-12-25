/**
 * Settings a module keeps for itself: the settings API neither lists nor
 * changes them, because they hold credentials or have rules and permissions
 * of their own.
 */
export const aiRuntimeSettingKey = "ai.runtime";

const internalSettingKeys: ReadonlySet<string> = new Set([aiRuntimeSettingKey]);

export function isInternalSettingKey(key: string) {
  return internalSettingKeys.has(key);
}
