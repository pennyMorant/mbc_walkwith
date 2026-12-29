import type {
  EventCheckInCode,
  EventRegistration,
  EventRegistrationListQuery,
  EventRegistrationMemberUpdateRequest,
  LifePost,
  LifePostStatus,
  LifePostUpdateRequest,
  LifePostUpsertRequest,
  MemberEventRegistrationListQuery
} from "@mbc/api-contracts";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNull,
  lt,
  or,
  sql
} from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import type { AppDb, AppTransaction } from "../../shared/db/client.js";
import { lockClientRequest } from "../../shared/db/client_request_lock.js";
import { publicPosts } from "../../shared/db/schema/life.js";
import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import type { NotificationIntentBuilder } from "../notifications/notification_outbox.js";
import { postgresNotificationOutbox } from "../notifications/postgres_notification_outbox.js";
import type {
  ClientRequestRegistration,
  EventCheckInCodeCreateInput,
  EventRegistrationAdminUpdateInput,
  EventRegistrationAttendanceInput,
  EventRegistrationCreateInput,
  EventRegistrationLockOperation
} from "./event_registration.repository.js";
import type { LifePostRepository } from "./life-post.repository.js";
import type { MemberEventRegistrationPage } from "./member_event_registration_page.js";
import type {
  EventParticipationSummary,
  LifePostListFilter,
  LifePostSummary,
  LifePostMutationOptions,
  LifePostReadState
} from "./life-post.repository.js";
import { PostgresEventRegistrationRepository } from "./postgres_event_registration.repository.js";
import {
  decodeLifePostListCursor,
  encodeLifePostListCursor,
  lifePostListKey
} from "./life_post_list_page.js";
import {
  afterLifePostListCursor,
  lifePostListOrder
} from "./postgres_life_post_list_filter.js";
import { PostgresLifePostReadStore } from "./postgres_life_post_read_store.js";
import { PostgresLifePostSummaryQueries } from "./postgres_life_post_summary_queries.js";
import {
  lifePostInsertValues,
  lifePostUpdateValues,
  postFromRow
} from "./postgres_life_post_mappers.js";

export class PostgresLifePostRepository implements LifePostRepository {
  private readonly eventRegistrations: PostgresEventRegistrationRepository;
  private readonly readStates: PostgresLifePostReadStore;
  private readonly summaries: PostgresLifePostSummaryQueries;

  constructor(private readonly db: AppDb) {
    this.eventRegistrations = new PostgresEventRegistrationRepository(db);
    this.readStates = new PostgresLifePostReadStore(db);
    this.summaries = new PostgresLifePostSummaryQueries(db);
  }

  async list(query: LifePostListFilter): Promise<ListPage<LifePost>> {
    const filters = [
      query.visibility
        ? inArray(publicPosts.visibility, [query.visibility].flat())
        : undefined,
      query.status ? eq(publicPosts.status, query.status) : undefined,
      query.type ? eq(publicPosts.type, query.type) : undefined,
      query.from
        ? or(
            gt(publicPosts.endsAt, new Date(query.from)),
            and(
              isNull(publicPosts.endsAt),
              gte(
                sql`coalesce(${publicPosts.startsAt}, ${publicPosts.updatedAt})`,
                new Date(query.from)
              )
            )
          )
        : undefined,
      query.to
        ? lt(
            sql`coalesce(${publicPosts.startsAt}, ${publicPosts.updatedAt})`,
            new Date(query.to)
          )
        : undefined,
      query.query
        ? or(
            containsText(publicPosts.type, query.query),
            containsText(publicPosts.title, query.query),
            containsText(publicPosts.body, query.query)
          )
        : undefined,
      query.cursor
        ? afterLifePostListCursor(
            decodeLifePostListCursor(query.cursor),
            query.sort
          )
        : undefined
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(publicPosts)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(...lifePostListOrder(query.sort))
      .limit(query.limit + 1);
    const last = rows.length > query.limit ? rows[query.limit - 1]! : null;
    return {
      items: rows.slice(0, query.limit).map(postFromRow),
      nextCursor: last && encodeLifePostListCursor(lifePostListKey(last))
    };
  }

  countPosts(): Promise<number> {
    return this.summaries.countPosts();
  }

  countByStatus(status: LifePostStatus): Promise<number> {
    return this.summaries.countByStatus(status);
  }

  searchSummaries(query: string, limit: number): Promise<LifePostSummary[]> {
    return this.summaries.searchSummaries(query, limit);
  }

  listRecentlyUpdatedSummaries(limit: number): Promise<LifePostSummary[]> {
    return this.summaries.listRecentlyUpdatedSummaries(limit);
  }

  summarizeEventParticipation(): Promise<EventParticipationSummary> {
    return this.summaries.summarizeEventParticipation();
  }

  async getById(id: string): Promise<LifePost | null> {
    const [row] = await this.db
      .select()
      .from(publicPosts)
      .where(eq(publicPosts.id, id))
      .limit(1);
    return row ? postFromRow(row) : null;
  }

  async listByImageMediaId(mediaId: string): Promise<LifePost[]> {
    const rows = await this.db
      .select()
      .from(publicPosts)
      .where(eq(publicPosts.imageMediaId, mediaId))
      .orderBy(desc(publicPosts.updatedAt), asc(publicPosts.id));
    return rows.map(postFromRow);
  }

  async create(
    input: LifePostUpsertRequest,
    clientRequest: ClientRequest,
    assertAllowed: () => void,
    audit: AuditLogBuilder<LifePost>
  ): Promise<ClientRequestResult<LifePost>> {
    return this.db.transaction(async (transaction) => {
      // Copies of one submission in flight at once wait here, and each
      // later one finds the first's post once it commits.
      await lockClientRequest(transaction, "life_post.create", clientRequest.id);
      const [earlier] = await transaction
        .select()
        .from(publicPosts)
        .where(eq(publicPosts.clientRequestId, clientRequest.id))
        .limit(1);
      if (earlier) {
        return {
          status: "earlier" as const,
          value: postFromRow(earlier),
          requestHash: earlier.clientRequestHash
        };
      }
      assertAllowed();
      const [row] = await transaction
        .insert(publicPosts)
        .values({
          ...lifePostInsertValues(input),
          clientRequestId: clientRequest.id,
          clientRequestHash: clientRequest.requestHash
        })
        .returning();
      if (!row) {
        throw new Error("Failed to create life post.");
      }
      const post = postFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(post));
      return { status: "created" as const, value: post };
    });
  }

  async update(
    id: string,
    input: LifePostUpdateRequest,
    options: LifePostMutationOptions,
    audit: AuditLogBuilder<LifePost>,
    notify?: NotificationIntentBuilder<LifePost>
  ): Promise<LifePost | null> {
    return this.withLockedPost(
      id,
      options,
      async (transaction, existingRow) => {
        const [row] = await transaction
          .update(publicPosts)
          .set({
            revision: sql`${publicPosts.revision} + 1`,
            ...lifePostUpdateValues(postFromRow(existingRow), input)
          })
          .where(eq(publicPosts.id, id))
          .returning();
        if (!row) {
          return null;
        }
        const post = postFromRow(row);
        const intent = notify?.(post);
        if (intent) {
          await postgresNotificationOutbox(transaction).queue(intent);
        }
        await new PostgresAuditRepository(transaction).record(audit(post));
        return post;
      }
    );
  }

  async delete(
    id: string,
    options: LifePostMutationOptions,
    audit: AuditLogBuilder<LifePost>
  ): Promise<boolean> {
    const deleted = await this.withLockedPost(
      id,
      options,
      async (transaction, existingRow) => {
        const rows = await transaction
          .delete(publicPosts)
          .where(eq(publicPosts.id, id))
          .returning({ id: publicPosts.id });
        if (rows.length === 0) {
          return false;
        }
        // The post as it is deleted, under the lock, for its audit row.
        await new PostgresAuditRepository(transaction).record(
          audit(postFromRow(existingRow))
        );
        return true;
      }
    );
    return deleted ?? false;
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

  listReadStates(
    userId: string,
    lifePostIds: readonly string[]
  ): Promise<LifePostReadState[]> {
    return this.readStates.listReadStates(userId, lifePostIds);
  }

  markRead(lifePostId: string, userId: string): Promise<LifePostReadState> {
    return this.readStates.markRead(lifePostId, userId);
  }

  private async withLockedPost<T>(
    id: string,
    options: LifePostMutationOptions,
    action: (
      transaction: AppTransaction,
      existing: typeof publicPosts.$inferSelect
    ) => Promise<T>
  ): Promise<T | null> {
    return this.db.transaction(async (transaction) => {
      const [existing] = await transaction
        .select()
        .from(publicPosts)
        .where(eq(publicPosts.id, id))
        .for("update");
      if (!existing) {
        return null;
      }
      if (existing.revision !== options.expectedRevision) {
        return null;
      }
      return action(transaction, existing);
    });
  }
}
