import type {
  LifePost,
  LifePostListQuery,
  LifePostStatus,
  LifePostUpdateRequest,
  LifePostUpsertRequest,
  LifePostVisibility
} from "@mbc/api-contracts";

import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import type { NotificationIntentBuilder } from "../notifications/notification_outbox.js";
import type { EventRegistrationRepository } from "./event_registration.repository.js";

export type LifePostSummary = Pick<
  LifePost,
  "id" | "title" | "type" | "status" | "sourceLocale" | "updatedAt"
>;

export interface LifePostRepository extends EventRegistrationRepository {
  list(query: LifePostListFilter): Promise<ListPage<LifePost>>;
  searchSummaries(query: string, limit: number): Promise<LifePostSummary[]>;
  listRecentlyUpdatedSummaries(limit: number): Promise<LifePostSummary[]>;
  countPosts(): Promise<number>;
  countByStatus(status: LifePostStatus): Promise<number>;
  summarizeEventParticipation(): Promise<EventParticipationSummary>;
  getById(id: string): Promise<LifePost | null>;
  listByImageMediaId(mediaId: string): Promise<LifePost[]>;
  // create, update and delete record the row audit builds from their result
  // in the change's transaction: the change and its audit commit or roll
  // back together. update also queues the notification notify builds in
  // that transaction (the notification outbox).
  // create returns the post an earlier request with the client request's id
  // created, writing and auditing nothing; otherwise assertAllowed throws
  // the refusal when the post may not be created.
  create(
    input: LifePostUpsertRequest,
    clientRequest: ClientRequest,
    assertAllowed: () => void,
    audit: AuditLogBuilder<LifePost>
  ): Promise<ClientRequestResult<LifePost>>;
  update(
    id: string,
    input: LifePostUpdateRequest,
    options: LifePostMutationOptions,
    audit: AuditLogBuilder<LifePost>,
    notify?: NotificationIntentBuilder<LifePost>
  ): Promise<LifePost | null>;
  // audit gets the post as it was deleted.
  delete(
    id: string,
    options: LifePostMutationOptions,
    audit: AuditLogBuilder<LifePost>
  ): Promise<boolean>;
  listReadStates(
    userId: string,
    lifePostIds: readonly string[]
  ): Promise<LifePostReadState[]>;
  markRead(lifePostId: string, userId: string): Promise<LifePostReadState>;
}

/** A list query whose posts may be of more than one visibility. */
export type LifePostListFilter = Omit<LifePostListQuery, "visibility"> & {
  visibility?:
    | LifePostVisibility
    | readonly LifePostVisibility[]
    | undefined;
};

export type LifePostMutationOptions = {
  expectedRevision: number;
};

export type EventParticipationSummary = {
  registrationCount: number;
  attendeeCount: number;
  checkedInCount: number;
};

export type LifePostReadState = {
  lifePostId: string;
  userId: string;
  readAt: string;
};
