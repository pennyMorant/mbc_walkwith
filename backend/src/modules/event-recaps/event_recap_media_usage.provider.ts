import type { MediaAssetUsage } from "@mbc/api-contracts";

import type { MediaUsageProvider } from "../media/media_usage.service.js";
import type { EventRecapRepository } from "./event_recap.repository.js";

export class EventRecapMediaUsageProvider implements MediaUsageProvider {
  constructor(private readonly repository: EventRecapRepository) {}

  async listUsages(mediaId: string): Promise<MediaAssetUsage[]> {
    const posts = await this.repository.listPostsByMediaId(mediaId);
    return posts.map((post) => ({
      source: "life_post",
      sourceId: post.lifePostId,
      sourceLabel: post.title,
      slot: "event_recap_photo"
    }));
  }
}
