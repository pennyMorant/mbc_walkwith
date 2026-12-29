import type { LocalizedResourceType } from "@mbc/api-contracts";

import type { ContentLocalizationResourceDirectory } from "./content-localization.service.js";
import type { EventRecapService } from "../event-recaps/event_recap.service.js";
import type { LifePostService } from "../life/life-post.service.js";
import { lifePostLocalizedFields } from "../life/life_post_read_projection.js";
import type { SermonService } from "../sermons/sermon.service.js";

const sermonFields = ["title", "summary", "transcriptText"] as const;

export class ApplicationContentLocalizationResourceDirectory implements ContentLocalizationResourceDirectory {
  constructor(private readonly lifePosts: LifePostService, private readonly eventRecaps: EventRecapService, private readonly sermons: SermonService) {}

  async get(resourceType: LocalizedResourceType, resourceId: string): ReturnType<ContentLocalizationResourceDirectory["get"]> {
    if (resourceType === "life_post") {
      const post = await this.lifePosts.getById(resourceId);
      return post ? { version: post.revision, publishPermission: post.status === "published" ? "life_posts:publish" : null, allowedFields: lifePostLocalizedFields, sourceFields: { title: post.title, body: post.body, meta: post.meta, ...(post.location ? { location: post.location } : {}), ...(post.ctaLabel ? { ctaLabel: post.ctaLabel } : {}) } } : null;
    }
    if (resourceType === "event_recap") {
      const recap = await this.eventRecaps.getById(resourceId);
      return recap
        ? {
            version: recap.textVersion,
            publishPermission:
              recap.status === "published" ? "life_posts:publish" : null,
            allowedFields: ["body"] as const,
            sourceFields: { body: recap.body }
          }
        : null;
    }
    if (resourceType === "sermon") {
      const sermon = await this.sermons.getById(resourceId);
      return sermon
        ? {
            version: sermon.revision,
            publishPermission:
              sermon.status === "published" ? "sermons:publish" : null,
            allowedFields: sermonFields,
            sourceFields: {
              title: sermon.title,
              ...(sermon.summary ? { summary: sermon.summary } : {}),
              ...(sermon.transcript?.text
                ? { transcriptText: sermon.transcript.text }
                : {})
            }
          }
        : null;
    }
    return null;
  }
}
