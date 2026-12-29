import type { SettingsRepository } from "./settings.repository.js";

/** The church's name (`church.name`), or "" when none is set. */
export async function readChurchName(
  settings: Pick<SettingsRepository, "getByKey">
) {
  const setting = await settings.getByKey("church.name");
  return typeof setting?.value === "string" ? setting.value.trim() : "";
}
