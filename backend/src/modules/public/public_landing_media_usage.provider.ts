import type { MediaAssetUsage } from "@mbc/api-contracts";

import type { MediaUsageProvider } from "../media/media_usage.service.js";
import type { SettingsRepository } from "../settings/settings.repository.js";
import {
  publicLandingSettingCategory,
  publicLandingSettingId
} from "../settings/public_landing/public_landing_setting_keys.js";
import { publicLandingSettingSchemas } from "../settings/public_landing/public_landing_setting_schemas.js";
import { publicLandingMediaReferences } from "../settings/public_landing/public_landing_media_references.js";

export class PublicLandingMediaUsageProvider implements MediaUsageProvider {
  constructor(private readonly repository: SettingsRepository) {}

  async listUsages(mediaId: string): Promise<MediaAssetUsage[]> {
    const settings = await this.repository.list({
      category: publicLandingSettingCategory,
      limit: 200
    });
    return settings.flatMap((setting) => {
      const id = publicLandingSettingId(setting.key);
      if (!id) return [];
      const parsed = publicLandingSettingSchemas[id].safeParse(setting.value);
      if (!parsed.success) return [];
      return publicLandingMediaReferences(id, parsed.data)
        .filter((reference) => reference.mediaId === mediaId)
        .map((reference) => ({
          source: "public_landing" as const,
          sourceId: reference.itemId
            ? `${setting.key}#${reference.itemId}`
            : setting.key,
          sourceLabel: reference.itemLabel
            ? `${setting.label}: ${reference.itemLabel}`
            : setting.label,
          slot: reference.slot
        }));
    });
  }
}
