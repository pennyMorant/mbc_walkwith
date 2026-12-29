import {
  publicLandingEventsSettingSchema,
  publicLandingGallerySettingSchema,
  publicLandingHeroSettingSchema,
  publicLandingPeopleSettingSchema,
  publicLandingScheduleSectionSchema,
  publicLandingServiceSettingSchema
} from "@mbc/api-contracts";

import { settingValueInvalid } from "../settings-errors.js";
import {
  publicLandingSettingId,
  type PublicLandingSettingId
} from "./public_landing_setting_keys.js";

export const publicLandingSettingSchemas = {
  hero: publicLandingHeroSettingSchema,
  service: publicLandingServiceSettingSchema,
  schedule: publicLandingScheduleSectionSchema,
  people: publicLandingPeopleSettingSchema,
  events: publicLandingEventsSettingSchema,
  gallery: publicLandingGallerySettingSchema
} as const satisfies Record<PublicLandingSettingId, unknown>;

export type PublicLandingSettingParseResult =
  | { handled: false }
  | { handled: true; id: PublicLandingSettingId; value: unknown };

export function parsePublicLandingSettingValue(
  key: string,
  value: unknown
): PublicLandingSettingParseResult {
  const id = publicLandingSettingId(key);
  if (!id) {
    return { handled: false };
  }

  const parsed = publicLandingSettingSchemas[id].safeParse(value);
  if (!parsed.success) {
    throw settingValueInvalid(key, parsed.error.flatten());
  }

  return { handled: true, id, value: parsed.data };
}
