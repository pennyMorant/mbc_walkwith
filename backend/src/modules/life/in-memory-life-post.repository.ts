import type {
  EventCheckInCode,
  EventRegistration,
  EventRegistrationListQuery,
  EventRegistrationMemberUpdateRequest,
  LifePost,
  LifePostListQuery,
  LifePostStatus,
  LifePostUpdateRequest,
  LifePostUpsertRequest,
  MemberEventRegistrationListQuery
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import type {
  AuditLogBuilder,
  AuditLogWriter
} from "../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../audit/deferred_audit_writer.js";
import type { InMemoryNotificationOutbox } from "../notifications/in_memory_notification_outbox.js";
import type { NotificationIntentBuilder } from "../notifications/notification_outbox.js";
import type {
  ClientRequestRegistration,
  EventCheckInCodeCreateInput,
  EventRegistrationAdminUpdateInput,
  EventRegistrationAttendanceInput,
  EventRegistrationCreateInput,
  EventRegistrationLockOperation
} from "./event_registration.repository.js";
import { InMemoryEventRegistrationRepository } from "./in_memory_event_registration.repository.js";
import { seedLifePosts } from "./in_memory_life_post_seed.js";
import type { LifePostRepository } from "./life-post.repository.js";
import type { MemberEventRegistrationPage } from "./member_event_registration_page.js";
import type {
  LifePostSummary,
  LifePostMutationOptions,
  LifePostReadState
} from "./life-post.repository.js";
import { lifePostRegistrationSummary } from "./life_post_registration_summary.js";
import {
  compareLifePosts,
  compareLifePostsByStartAsc,
  postTouchesRange
} from "./in_memory_life_post_ordering.js";

export class InMemoryLifePostRepository implements LifePostRepository {
  private posts = new Map<string, LifePost>(
    seedLifePosts.map((post) => [post.id, post])
  );
  private readStates = new Map<string, LifePostReadState>();
  private readonly eventRegistrations: InMemoryEventRegistrationRepository;

  // The audit writer is where post changes and registration locks commit
  // their audit rows; notifications is where a publish queues its push.
  constructor(
    private readonly audit: AuditLogWriter,
    private readonly notifications: InMemoryNotificationOutbox
  ) {
    this.eventRegistrations = new InMemoryEventRegistrationRepository(
      (id) => this.getById(id),
      audit
    );
  }

  async list(query: LifePostListQuery): Promise<LifePost[]> {
    const normalizedQuery = query.query?.trim().toLowerCase();
    return [...this.posts.values()]
      .filter((post) => {
        if (query.visibility && post.visibility !== query.visibility) {
          return false;
        }
        if (query.status && post.status !== query.status) {
          return false;
        }
        if (query.type && post.type !== query.type) {
          return false;
        }
        if (!postTouchesRange(post, query.from, query.to)) {
          return false;
        }
        if (normalizedQuery) {
          return [post.type, post.title, post.body, post.meta]
            .join(" ")
            .toLowerCase()
            .includes(normalizedQuery);
        }
        return true;
      })
      .sort(
        query.sort === "starts_at_asc"
          ? compareLifePostsByStartAsc
          : compareLifePosts
      )
      .slice(query.offset, query.offset + query.limit);
  }

  async countPosts(): Promise<number> {
    return this.posts.size;
  }

  async countByStatus(status: LifePostStatus): Promise<number> {
    return [...this.posts.values()].filter((post) => post.status === status).length;
  }

  async searchSummaries(query: string, limit: number): Promise<LifePostSummary[]> {
    return (await this.list({ query, limit, offset: 0 })).map(toLifePostSummary);
  }

  async listRecentlyUpdatedSummaries(limit: number): Promise<LifePostSummary[]> {
    return [...this.posts.values()]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, limit)
      .map(toLifePostSummary);
  }

  async summarizeEventParticipation() {
    return this.eventRegistrations.summarizeParticipation();
  }

  async getById(id: string): Promise<LifePost | null> {
    return this.posts.get(id) ?? null;
  }

  async listByImageMediaId(mediaId: string): Promise<LifePost[]> {
    return [...this.posts.values()].filter(
      (post) => post.imageMediaId === mediaId
    );
  }

  async create(
    input: LifePostUpsertRequest,
    audit: AuditLogBuilder<LifePost>
  ): Promise<LifePost> {
    const now = new Date().toISOString();
    const post: LifePost = {
      id: randomUUID(),
      revision: 0,
      sourceLocale: input.sourceLocale,
      type: input.type,
      title: input.title,
      body: input.body,
      meta: input.meta,
      iconName: input.iconName,
      startsAt: input.startsAt ?? null,
      endsAt: input.endsAt ?? null,
      visibility: input.visibility,
      imageMediaId: input.imageMediaId ?? null,
      imageUrl: null,
      sort: input.sort,
      ctaLabel: cleanNullableString(input.ctaLabel),
      ctaUrl: cleanNullableString(input.ctaUrl),
      registrationEnabled: input.registrationEnabled,
      registrationCapacity: input.registrationCapacity ?? null,
      registrationDeadline: input.registrationDeadline ?? null,
      registrationAllowCancellation: input.registrationAllowCancellation,
      registrationMaxPartySize: input.registrationMaxPartySize,
      registrationSummary: lifePostRegistrationSummary(input),
      status: input.status,
      updatedAt: now
    };
    await this.audited(post.id, audit, async () => {
      this.posts.set(post.id, post);
      return post;
    });
    return post;
  }

  async update(
    id: string,
    input: LifePostUpdateRequest,
    options: LifePostMutationOptions,
    audit: AuditLogBuilder<LifePost>,
    notify?: NotificationIntentBuilder<LifePost>
  ): Promise<LifePost | null> {
    return this.audited(
      id,
      audit,
      async () => this.updateNow(id, input, options),
      notify
    );
  }

  async delete(
    id: string,
    options: LifePostMutationOptions,
    audit: AuditLogBuilder<LifePost>
  ): Promise<boolean> {
    const deleted = await this.audited(id, audit, async () => {
      const existing = this.posts.get(id);
      if (!existing || existing.revision !== options.expectedRevision) {
        return null;
      }
      this.posts.delete(id);
      return existing;
    });
    return deleted !== null;
  }

  // Like the Postgres transactions: a change's audit row is written only
  // once the change succeeded, and a failed change or audit puts the post
  // back and takes back the notification it queued.
  private audited(
    id: string,
    audit: AuditLogBuilder<LifePost>,
    change: () => Promise<LifePost | null>,
    notify?: NotificationIntentBuilder<LifePost>
  ): Promise<LifePost | null> {
    const outbox = this.notifications.begin();
    const rollback = rememberEntries(this.posts, (_, key) => key === id);
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        const post = await change();
        const intent = post ? notify?.(post) : null;
        if (intent) {
          await outbox.queue(intent);
        }
        if (post) {
          await writer.record(audit(post));
        }
        return post;
      },
      () => {
        rollback();
        outbox.rollback();
      }
    );
  }

  private updateNow(
    id: string,
    input: LifePostUpdateRequest,
    options: LifePostMutationOptions
  ): LifePost | null {
    const existing = this.posts.get(id);
    if (!existing || existing.revision !== options.expectedRevision) {
      return null;
    }
    const updated: LifePost = {
      ...existing,
      revision: existing.revision + 1,
      sourceLocale: input.sourceLocale ?? existing.sourceLocale,
      type: input.type ?? existing.type,
      title: input.title ?? existing.title,
      body: input.body ?? existing.body,
      meta: input.meta ?? existing.meta,
      iconName: input.iconName ?? existing.iconName,
      startsAt:
        input.startsAt === undefined ? existing.startsAt : input.startsAt,
      endsAt: input.endsAt === undefined ? existing.endsAt : input.endsAt,
      visibility: input.visibility ?? existing.visibility,
      imageMediaId:
        input.imageMediaId === undefined
          ? existing.imageMediaId
          : input.imageMediaId,
      imageUrl: null,
      sort: input.sort ?? existing.sort,
      ctaLabel:
        input.ctaLabel === undefined
          ? existing.ctaLabel
          : cleanNullableString(input.ctaLabel),
      ctaUrl:
        input.ctaUrl === undefined
          ? existing.ctaUrl
          : cleanNullableString(input.ctaUrl),
      registrationEnabled:
        input.registrationEnabled ?? existing.registrationEnabled,
      registrationCapacity:
        input.registrationCapacity === undefined
          ? existing.registrationCapacity
          : input.registrationCapacity,
      registrationDeadline:
        input.registrationDeadline === undefined
          ? existing.registrationDeadline
          : input.registrationDeadline,
      registrationAllowCancellation:
        input.registrationAllowCancellation ??
        existing.registrationAllowCancellation,
      registrationMaxPartySize:
        input.registrationMaxPartySize ?? existing.registrationMaxPartySize,
      registrationSummary: lifePostRegistrationSummary({
        registrationEnabled:
          input.registrationEnabled ?? existing.registrationEnabled,
        registrationCapacity:
          input.registrationCapacity === undefined
            ? existing.registrationCapacity
            : input.registrationCapacity,
        registrationDeadline:
          input.registrationDeadline === undefined
            ? existing.registrationDeadline
            : input.registrationDeadline,
        registrationAllowCancellation:
          input.registrationAllowCancellation ??
          existing.registrationAllowCancellation,
        registrationMaxPartySize:
          input.registrationMaxPartySize ?? existing.registrationMaxPartySize
      }),
      status: input.status ?? existing.status,
      updatedAt: new Date().toISOString()
    };
    this.posts.set(id, updated);
    return updated;
  }

  async listRegistrations(
    lifePostId: string,
    query: EventRegistrationListQuery
  ) {
    return this.eventRegistrations.listRegistrations(lifePostId, query);
  }

  async listAllRegistrations(lifePostId: string): Promise<EventRegistration[]> {
    return this.eventRegistrations.listAllRegistrations(lifePostId);
  }

  async getRegistrationById(
    lifePostId: string,
    registrationId: string
  ): Promise<EventRegistration | null> {
    return this.eventRegistrations.getRegistrationById(
      lifePostId,
      registrationId
    );
  }

  async getActiveRegistrationForUser(
    lifePostId: string,
    userId: string
  ): Promise<EventRegistration | null> {
    return this.eventRegistrations.getActiveRegistrationForUser(
      lifePostId,
      userId
    );
  }

  async listActiveRegistrationsForUser(
    userId: string,
    query: MemberEventRegistrationListQuery
  ): Promise<MemberEventRegistrationPage> {
    return this.eventRegistrations.listActiveRegistrationsForUser(userId, query);
  }

  async getRegistrationByClientRequest(
    lifePostId: string,
    clientRequestId: string
  ): Promise<ClientRequestRegistration | null> {
    return this.eventRegistrations.getRegistrationByClientRequest(
      lifePostId,
      clientRequestId
    );
  }

  async withEventRegistrationLock<T>(
    lifePostId: string,
    operation: EventRegistrationLockOperation<T>
  ): Promise<T> {
    return this.eventRegistrations.withEventRegistrationLock(
      lifePostId,
      operation
    );
  }

  async countActiveRegistrationPartySize(lifePostId: string): Promise<number> {
    return this.eventRegistrations.countActiveRegistrationPartySize(lifePostId);
  }

  async createRegistration(
    input: EventRegistrationCreateInput
  ): Promise<EventRegistration> {
    return this.eventRegistrations.createRegistration(input);
  }

  async cancelRegistration(
    lifePostId: string,
    userId: string
  ): Promise<EventRegistration | null> {
    return this.eventRegistrations.cancelRegistration(lifePostId, userId);
  }

  async updateRegistrationForUser(
    lifePostId: string,
    userId: string,
    input: EventRegistrationMemberUpdateRequest
  ): Promise<EventRegistration | null> {
    return this.eventRegistrations.updateRegistrationForUser(
      lifePostId,
      userId,
      input
    );
  }

  async checkInRegistrationForUser(
    lifePostId: string,
    userId: string,
    input: EventRegistrationAttendanceInput
  ): Promise<EventRegistration | null> {
    return this.eventRegistrations.checkInRegistrationForUser(
      lifePostId,
      userId,
      input
    );
  }

  async getActiveCheckInCode(
    lifePostId: string
  ): Promise<EventCheckInCode | null> {
    return this.eventRegistrations.getActiveCheckInCode(lifePostId);
  }

  async createCheckInCode(
    input: EventCheckInCodeCreateInput
  ): Promise<EventCheckInCode> {
    return this.eventRegistrations.createCheckInCode(input);
  }

  async disableActiveCheckInCodes(lifePostId: string): Promise<void> {
    return this.eventRegistrations.disableActiveCheckInCodes(lifePostId);
  }

  async getCheckInCodeByValue(value: string): Promise<EventCheckInCode | null> {
    return this.eventRegistrations.getCheckInCodeByValue(value);
  }

  async updateRegistration(
    lifePostId: string,
    registrationId: string,
    input: EventRegistrationAdminUpdateInput
  ): Promise<EventRegistration | null> {
    return this.eventRegistrations.updateRegistration(
      lifePostId,
      registrationId,
      input
    );
  }

  async listReadStates(
    userId: string,
    lifePostIds: readonly string[]
  ): Promise<LifePostReadState[]> {
    const requestedIds = new Set(lifePostIds);
    return [...this.readStates.values()].filter(
      (state) => state.userId === userId && requestedIds.has(state.lifePostId)
    );
  }

  async markRead(
    lifePostId: string,
    userId: string
  ): Promise<LifePostReadState> {
    const state: LifePostReadState = {
      lifePostId,
      userId,
      readAt: new Date().toISOString()
    };
    this.readStates.set(readStateKey(lifePostId, userId), state);
    return state;
  }
}

function toLifePostSummary(post: LifePost): LifePostSummary {
  const { id, title, type, status, sourceLocale, updatedAt } = post;
  return { id, title, type, status, sourceLocale, updatedAt };
}

function readStateKey(lifePostId: string, userId: string) {
  return `${userId}:${lifePostId}`;
}

function cleanNullableString(value: string | null | undefined): string | null {
  const clean = value?.trim();
  return clean ? clean : null;
}
