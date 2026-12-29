import { endOfDayInZone } from "../../shared/time/zoned_time.js";
import type { SettingsRepository } from "./settings.repository.js";

export const defaultChurchTimeZone = "America/Los_Angeles";

/** The time zone the church keeps its calendar in (`church.timezone`). */
export async function readChurchTimeZone(
  settings: Pick<SettingsRepository, "getByKey">
) {
  const setting = await settings.getByKey("church.timezone");
  return typeof setting?.value === "string" && setting.value.trim()
    ? setting.value.trim()
    : defaultChurchTimeZone;
}

/**
 * When the church's day ends: a next contact set for before then is due.
 */
export async function readEndOfChurchDay(
  settings: Pick<SettingsRepository, "getByKey">,
  now = new Date()
) {
  return endOfDayInZone(now, await readChurchTimeZone(settings));
}
