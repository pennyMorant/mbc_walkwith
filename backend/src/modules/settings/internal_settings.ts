/**
 * Settings a module keeps for itself: the settings API neither lists nor
 * changes them, because they hold credentials, have rules and permissions of
 * their own, or belong to a file.
 */
export const aiRuntimeSettingKey = "ai.runtime";

/** Written with the file it names (`AndroidAppService`). */
export const androidTestAppSettingKey = "app.androidTest";

const internalSettingKeys: ReadonlySet<string> = new Set([
  aiRuntimeSettingKey,
  androidTestAppSettingKey
]);

export function isInternalSettingKey(key: string) {
  return internalSettingKeys.has(key);
}
