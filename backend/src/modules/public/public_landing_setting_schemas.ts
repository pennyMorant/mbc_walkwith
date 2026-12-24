import {
  publicLandingActionListSettingSchema,
  publicLandingActionSettingSchema,
  publicLandingAppSettingSchema,
  publicLandingContactSettingSchema,
  publicLandingEntranceSettingSchema,
  publicLandingEventsConfigSchema,
  publicLandingGallerySettingSchema,
  publicLandingHeroSettingSchema,
  publicLandingIdentitySchema,
  publicLandingMissionSectionSchema,
  publicLandingPeopleSettingSchema,
  publicLandingScheduleSectionSchema,
  publicLandingServiceSettingSchema
} from "@mbc/api-contracts";
import type { z } from "zod";

import { settingValueInvalid } from "../settings/settings-errors.js";
import {
  publicLandingSettingKeyParts,
  type PublicLandingSettingId
} from "./public_landing_setting_keys.js";

export const publicLandingSettingSchemaById = new Map<
  PublicLandingSettingId,
  z.ZodTypeAny
>([
  ["identity", publicLandingIdentitySchema],
  ["brandAction", publicLandingActionSettingSchema],
  ["navigation", publicLandingActionListSettingSchema],
  ["headerActions", publicLandingActionListSettingSchema],
  ["mobileActions", publicLandingActionListSettingSchema],
  ["hero", publicLandingHeroSettingSchema],
  ["mission", publicLandingMissionSectionSchema],
  ["service", publicLandingServiceSettingSchema],
  ["schedule", publicLandingScheduleSectionSchema],
  ["people", publicLandingPeopleSettingSchema],
  ["events", publicLandingEventsConfigSchema],
  ["gallery", publicLandingGallerySettingSchema],
  ["entrance", publicLandingEntranceSettingSchema],
  ["app", publicLandingAppSettingSchema],
  ["contact", publicLandingContactSettingSchema],
  ["footerActions", publicLandingActionListSettingSchema]
]);

export type PublicLandingSettingParseResult =
  | { handled: false }
  | { handled: true; value: unknown };

export function parsePublicLandingSettingValue(
  key: string,
  value: unknown
): PublicLandingSettingParseResult {
  const parts = publicLandingSettingKeyParts(key);
  if (!parts) {
    return { handled: false };
  }

  const schema = publicLandingSettingSchemaById.get(parts.id);
  if (!schema) {
    return { handled: false };
  }

  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw settingValueInvalid(key, parsed.error.flatten());
  }

  return { handled: true, value: parsed.data };
}
