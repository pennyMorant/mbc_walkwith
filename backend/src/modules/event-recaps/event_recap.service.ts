import type {
  EventRecap,
  EventRecapPublishRequest,
  EventRecapSaveRequest,
  LifePost
} from "@mbc/api-contracts";

import { lifePostNotFound } from "../life/life-post-errors.js";
import type { LifePostService } from "../life/life-post.service.js";
import type { MediaService } from "../media/media.service.js";
import type {
  EventRecapAudit,
  EventRecapListQuery,
  EventRecapRecord,
  EventRecapRepository
} from "./event_recap.repository.js";
import {
  eventRecapNotAnEvent,
  eventRecapPhotoConsentRequired,
  eventRecapPublishPermissionDenied,
  eventRecapStateChanged,
  eventRecapTextMissing
} from "./event_recap_errors.js";

export type EventRecapActor = {
  adminUserId: string | null;
  canPublish: boolean;
};

/**
 * What the website shows of an event afterwards. It has its own draft and
 * publication: neither changes the event. Every change is audited in its
 * transaction.
 */
export class EventRecapService {
  constructor(
    private readonly repository: EventRecapRepository,
    private readonly lifePosts: LifePostService,
    private readonly media: MediaService
  ) {}

  getById(id: string) {
    return this.repository.getById(id);
  }

  async getForEditor(lifePostId: string): Promise<EventRecap | null> {
    await this.eventOf(lifePostId);
    const recap = await this.repository.getByLifePostId(lifePostId);
    return recap && this.withPhotoUrls(recap);
  }

  /** The published recap of an event, for its page. */
  async findPublished(lifePostId: string): Promise<EventRecapRecord | null> {
    const recap = await this.repository.getByLifePostId(lifePostId);
    return recap?.status === "published" ? recap : null;
  }

  listPublished(query: EventRecapListQuery) {
    return this.repository.listPublished(query, new Date());
  }

  /**
   * Replaces the recap with what the editor holds. A published one stays
   * published, so that takes the publishing permission, a text, and for new
   * photos the consent of those in them.
   */
  async save(
    lifePostId: string,
    input: EventRecapSaveRequest,
    actor: EventRecapActor
  ): Promise<EventRecap> {
    await this.eventOf(lifePostId);
    const { expectedRevision, photoConsentConfirmed, ...content } = input;
    const before = await this.repository.getByLifePostId(lifePostId);
    if ((before?.revision ?? 0) !== expectedRevision) {
      throw eventRecapStateChanged(lifePostId);
    }
    const had = new Set(before?.photos.map((photo) => photo.mediaId));
    const added = content.photos.filter((photo) => !had.has(photo.mediaId));
    if (before?.status === "published") {
      if (!actor.canPublish) throw eventRecapPublishPermissionDenied(lifePostId);
      if (!content.body) throw eventRecapTextMissing(lifePostId);
      if (added.length > 0 && !photoConsentConfirmed) {
        throw eventRecapPhotoConsentRequired(lifePostId);
      }
    }
    // A photo restricted since it was added may stay: nobody sees it.
    for (const photo of added) {
      await this.media.assertPublicImageReference(photo.mediaId);
    }
    return this.changed(
      lifePostId,
      await this.repository.save(
        lifePostId,
        content,
        expectedRevision,
        recapAudit("event_recap.save", actor, { photoConsentConfirmed })
      )
    );
  }

  async publish(
    lifePostId: string,
    input: EventRecapPublishRequest,
    actor: EventRecapActor
  ): Promise<EventRecap> {
    await this.eventOf(lifePostId);
    const recap = await this.repository.getByLifePostId(lifePostId);
    if (!recap || recap.revision !== input.expectedRevision) {
      throw eventRecapStateChanged(lifePostId);
    }
    if (!recap.body) throw eventRecapTextMissing(lifePostId);
    if (recap.photos.length > 0 && !input.photoConsentConfirmed) {
      throw eventRecapPhotoConsentRequired(lifePostId);
    }
    return this.changed(
      lifePostId,
      await this.repository.setStatus(
        lifePostId,
        "published",
        input.expectedRevision,
        recapAudit("event_recap.publish", actor, {
          photoConsentConfirmed: input.photoConsentConfirmed
        })
      )
    );
  }

  /** Takes the recap off the website; what it holds stays as a draft. */
  async unpublish(
    lifePostId: string,
    expectedRevision: number,
    actor: EventRecapActor
  ): Promise<EventRecap> {
    await this.eventOf(lifePostId);
    return this.changed(
      lifePostId,
      await this.repository.setStatus(
        lifePostId,
        "draft",
        expectedRevision,
        recapAudit("event_recap.unpublish", actor)
      )
    );
  }

  private async eventOf(lifePostId: string): Promise<LifePost> {
    const post = await this.lifePosts.getById(lifePostId);
    if (!post) throw lifePostNotFound(lifePostId);
    if (post.type !== "event") throw eventRecapNotAnEvent(lifePostId);
    return post;
  }

  private changed(lifePostId: string, recap: EventRecapRecord | null) {
    if (!recap) throw eventRecapStateChanged(lifePostId);
    return this.withPhotoUrls(recap);
  }

  private async withPhotoUrls(recap: EventRecapRecord): Promise<EventRecap> {
    const assets = await this.media.findPublicByIds(
      recap.photos.map((photo) => photo.mediaId)
    );
    return {
      ...recap,
      photos: recap.photos.map((photo) => {
        const asset = assets.get(photo.mediaId);
        return {
          ...photo,
          url: asset?.url ?? null,
          previewUrl: asset?.previewUrl ?? asset?.url ?? null
        };
      })
    };
  }
}

function recapAudit(
  action: "event_recap.save" | "event_recap.publish" | "event_recap.unpublish",
  actor: EventRecapActor,
  details: Record<string, unknown> = {}
): EventRecapAudit {
  return (before, after) => ({
    actorUserId: actor.adminUserId,
    action,
    resourceType: "event_recap",
    resourceId: after.id,
    beforeJson: before,
    afterJson: { ...after, ...details }
  });
}
