import type { MediaAssetUsage } from "@mbc/api-contracts";

import type { MediaUsageProvider } from "../media/media_usage.service.js";
import type { SermonRepository } from "./sermon.repository.js";

export class SermonMediaUsageProvider implements MediaUsageProvider {
  constructor(private readonly repository: SermonRepository) {}

  async listUsages(mediaId: string): Promise<MediaAssetUsage[]> {
    const sermons = await this.repository.listByCoverMediaId(mediaId);
    return sermons.map((sermon) => ({
      source: "sermon",
      sourceId: sermon.id,
      sourceLabel: sermon.title,
      slot: "sermon_cover"
    }));
  }
}
