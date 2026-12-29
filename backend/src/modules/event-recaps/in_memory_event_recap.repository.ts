import type { EventRecapStatus, LifePost } from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import {
  type ListPage,
  pageAfterListCursor
} from "../../shared/pagination/list_cursor.js";
import type { AuditLogWriter } from "../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../audit/deferred_audit_writer.js";
import { isPublicEvent } from "../life/public_event_post.js";
import {
  type EventRecapAudit,
  type EventRecapContent,
  type EventRecapListQuery,
  type EventRecapRecord,
  type EventRecapRepository,
  nextTextVersion,
  type PublishedEventRecap
} from "./event_recap.repository.js";

export class InMemoryEventRecapRepository implements EventRecapRepository {
  // By the event's id.
  private readonly recaps = new Map<string, EventRecapRecord>();

  constructor(
    private readonly audit: AuditLogWriter,
    private readonly posts: { getById(id: string): Promise<LifePost | null> }
  ) {}

  async getById(id: string): Promise<EventRecapRecord | null> {
    return [...this.recaps.values()].find((recap) => recap.id === id) ?? null;
  }

  async getByLifePostId(lifePostId: string): Promise<EventRecapRecord | null> {
    return this.recaps.get(lifePostId) ?? null;
  }

  save(
    lifePostId: string,
    content: EventRecapContent,
    expectedRevision: number,
    audit: EventRecapAudit
  ): Promise<EventRecapRecord | null> {
    return this.change(lifePostId, expectedRevision, audit, (before) =>
      before
        ? { ...before, ...content, textVersion: nextTextVersion(before, content) }
        : {
            ...content,
            id: randomUUID(),
            lifePostId,
            revision: 0,
            textVersion: 1,
            status: "draft",
            publishedAt: null,
            updatedAt: ""
          }
    );
  }

  setStatus(
    lifePostId: string,
    status: EventRecapStatus,
    expectedRevision: number,
    audit: EventRecapAudit
  ): Promise<EventRecapRecord | null> {
    return this.change(lifePostId, expectedRevision, audit, (before) =>
      before && {
        ...before,
        status,
        publishedAt: status === "published" ? new Date().toISOString() : null
      }
    );
  }

  async listPublished(
    query: EventRecapListQuery,
    now: Date
  ): Promise<ListPage<PublishedEventRecap>> {
    const published: PublishedEventRecap[] = [];
    for (const recap of this.recaps.values()) {
      const post = await this.posts.getById(recap.lifePostId);
      if (!post || !isPublicEvent(post) || !recap.publishedAt) continue;
      const happenedAt = post.startsAt ?? recap.publishedAt;
      if (new Date(happenedAt) <= now) {
        published.push({ post, recap, happenedAt });
      }
    }
    return pageAfterListCursor(
      published,
      ({ post, happenedAt }) => ({ at: happenedAt, id: post.id }),
      query
    );
  }

  async listPostsByMediaId(mediaId: string) {
    const used = [...this.recaps.values()].filter((recap) =>
      recap.photos.some((photo) => photo.mediaId === mediaId)
    );
    const posts = await Promise.all(
      used.map((recap) => this.posts.getById(recap.lifePostId))
    );
    return posts.flatMap((post) =>
      post ? [{ lifePostId: post.id, title: post.title }] : []
    );
  }

  private async change(
    lifePostId: string,
    expectedRevision: number,
    audit: EventRecapAudit,
    apply: (before: EventRecapRecord | null) => EventRecapRecord | null
  ): Promise<EventRecapRecord | null> {
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        const before = this.recaps.get(lifePostId) ?? null;
        if ((before?.revision ?? 0) !== expectedRevision) return null;
        const changed = apply(before);
        if (!changed) return null;
        const after = {
          ...changed,
          revision: expectedRevision + 1,
          updatedAt: new Date().toISOString()
        };
        this.recaps.set(lifePostId, after);
        await writer.record(audit(before, after));
        return after;
      },
      rememberEntries(this.recaps, (_, id) => id === lifePostId)
    );
  }
}
