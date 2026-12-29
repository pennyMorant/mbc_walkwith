import type {
  ContentLocale,
  EventRecapStatus,
  LifePost
} from "@mbc/api-contracts";

import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogInput } from "../audit/audit.repository.js";

export type EventRecapContent = {
  sourceLocale: ContentLocale;
  body: string;
  videoUrl: string | null;
  albumUrl: string | null;
  coverMediaId: string | null;
  photos: { mediaId: string; caption: string }[];
};

export type EventRecapRecord = EventRecapContent & {
  id: string;
  lifePostId: string;
  revision: number;
  textVersion: number;
  status: EventRecapStatus;
  publishedAt: string | null;
  updatedAt: string;
};

/** The row of a change, from the recap before it (null for a new one). */
export type EventRecapAudit = (
  before: EventRecapRecord | null,
  after: EventRecapRecord
) => AuditLogInput;

export type PublishedEventRecap = {
  post: LifePost;
  recap: EventRecapRecord;
  /** When the event was, or when the recap was published. */
  happenedAt: string;
};

export type EventRecapListQuery = {
  limit: number;
  cursor?: string | undefined;
};

/**
 * Each change is applied only to the recap at expectedRevision, with its
 * audit row in the same transaction; otherwise it changes nothing and
 * returns null.
 */
export interface EventRecapRepository {
  getById(id: string): Promise<EventRecapRecord | null>;
  getByLifePostId(lifePostId: string): Promise<EventRecapRecord | null>;
  /** Creates the event's recap when expectedRevision is 0. */
  save(
    lifePostId: string,
    content: EventRecapContent,
    expectedRevision: number,
    audit: EventRecapAudit
  ): Promise<EventRecapRecord | null>;
  setStatus(
    lifePostId: string,
    status: EventRecapStatus,
    expectedRevision: number,
    audit: EventRecapAudit
  ): Promise<EventRecapRecord | null>;
  /**
   * The published recaps of public events that have started, latest event
   * first.
   */
  listPublished(
    query: EventRecapListQuery,
    now: Date
  ): Promise<ListPage<PublishedEventRecap>>;
  /** The events whose recap has the photo. */
  listPostsByMediaId(
    mediaId: string
  ): Promise<{ lifePostId: string; title: string }[]>;
}

/** The text version after a change: a new text needs new translations. */
export function nextTextVersion(
  before: EventRecapRecord,
  after: EventRecapContent
) {
  return before.body === after.body && before.sourceLocale === after.sourceLocale
    ? before.textVersion
    : before.textVersion + 1;
}
