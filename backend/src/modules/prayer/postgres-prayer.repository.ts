import type {
  AdminPrayerRequest,
  AdminPrayerRequestListQuery,
  AdminPrayerRequestUpdateRequest,
  MemberPrayerRequestListQuery,
  MemberSharedPrayerRequestListQuery,
  PrayerRequest,
  PrayerRequestListQuery,
  PrayerStatus
} from "@mbc/api-contracts";
import {
  and,
  count,
  desc,
  eq,
  isNull,
  or,
  type SQL
} from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import type { AppDb, AppTransaction } from "../../shared/db/client.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import { lockClientRequest } from "../../shared/db/client_request_lock.js";
import { prayerRequests } from "../../shared/db/schema/prayer.js";
import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import {
  decodeListCursor,
  listPageFromRows,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import type { NotificationIntentBuilder } from "../notifications/notification_outbox.js";
import { postgresNotificationOutbox } from "../notifications/postgres_notification_outbox.js";
import type {
  PrayerModerationChange,
  PrayerRepository,
  PrayerRequestCreateRecord
} from "./prayer.repository.js";

export class PostgresPrayerRepository implements PrayerRepository {
  constructor(private readonly db: AppDb) {}

  async listVisible(
    query: PrayerRequestListQuery
  ): Promise<ListPage<PrayerRequest>> {
    return this.selectPage(
      query,
      publicPrayerFromRow,
      and(
        eq(prayerRequests.status, "approved"),
        eq(prayerRequests.visibility, "public"),
        query.visibility
          ? eq(prayerRequests.visibility, query.visibility)
          : undefined,
        query.groupId ? eq(prayerRequests.groupId, query.groupId) : undefined
      )
    );
  }

  async listByAuthor(
    authorUserId: string,
    query: MemberPrayerRequestListQuery
  ): Promise<ListPage<PrayerRequest>> {
    return this.selectPage(
      query,
      publicPrayerFromRow,
      and(
        eq(prayerRequests.authorUserId, authorUserId),
        query.status ? eq(prayerRequests.status, query.status) : undefined,
        query.visibility
          ? eq(prayerRequests.visibility, query.visibility)
          : undefined
      )
    );
  }

  async listSharedForMember(
    query: MemberSharedPrayerRequestListQuery
  ): Promise<ListPage<PrayerRequest>> {
    const visibilityFilter = sharedVisibilityFilter(query);
    if (!visibilityFilter) {
      return { items: [], nextCursor: null };
    }

    return this.selectPage(
      query,
      publicPrayerFromRow,
      and(
        eq(prayerRequests.status, "approved"),
        visibilityFilter
      )
    );
  }

  async listAdmin(
    query: AdminPrayerRequestListQuery
  ): Promise<ListPage<AdminPrayerRequest>> {
    const filters = [
      query.status ? eq(prayerRequests.status, query.status) : undefined,
      query.visibility
        ? eq(prayerRequests.visibility, query.visibility)
        : undefined,
      query.groupId ? eq(prayerRequests.groupId, query.groupId) : undefined,
      query.query
        ? or(
            containsText(prayerRequests.title, query.query),
            containsText(prayerRequests.body, query.query),
            containsText(prayerRequests.submitterName, query.query),
            containsText(prayerRequests.submitterEmail, query.query),
            containsText(prayerRequests.moderationNote, query.query)
          )
        : undefined
    ].filter((filter) => filter !== undefined);

    return this.selectPage(query, adminPrayerFromRow, and(...filters));
  }

  /** A page of the requests [filter] keeps, newest first. */
  private async selectPage<Item>(
    query: { limit: number; cursor?: string | undefined },
    toItem: (row: typeof prayerRequests.$inferSelect) => Item,
    filter: SQL | undefined
  ): Promise<ListPage<Item>> {
    const rows = await this.db
      .select()
      .from(prayerRequests)
      .where(
        and(
          filter,
          afterListCursor(
            prayerRequests.createdAt,
            prayerRequests.id,
            query.cursor ? decodeListCursor(query.cursor) : null
          )
        )
      )
      .orderBy(desc(prayerRequests.createdAt), desc(prayerRequests.id))
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.createdAt, id: row.id }),
      toItem
    );
  }

  async countAdminByStatus(status: PrayerStatus): Promise<number> {
    const [row] = await this.db
      .select({ value: count() })
      .from(prayerRequests)
      .where(eq(prayerRequests.status, status));
    return Number(row?.value ?? 0);
  }

  async getById(id: string): Promise<AdminPrayerRequest | null> {
    const [row] = await this.db
      .select()
      .from(prayerRequests)
      .where(eq(prayerRequests.id, id))
      .limit(1);
    return row ? adminPrayerFromRow(row) : null;
  }

  async create(
    input: PrayerRequestCreateRecord,
    audit: AuditLogBuilder<AdminPrayerRequest>
  ): Promise<ClientRequestResult<AdminPrayerRequest>> {
    return this.db.transaction(async (transaction) => {
      // Copies of one submission in flight at once wait here, and each
      // later one finds the first's request once it commits.
      await lockClientRequest(
        transaction,
        "prayer.request",
        input.clientRequest.id
      );
      const earlier = await findBySubmission(transaction, input);
      if (earlier) {
        return {
          status: "earlier" as const,
          value: adminPrayerFromRow(earlier),
          requestHash: earlier.clientRequestHash
        };
      }
      const now = new Date();
      const [row] = await transaction
        .insert(prayerRequests)
        .values({
          authorUserId: input.authorUserId,
          title: input.title,
          body: input.body,
          visibility: input.visibility,
          groupId: input.groupId,
          status: "pending",
          submitterName: input.submitterName,
          submitterEmail: input.submitterEmail,
          clientRequestId: input.clientRequest.id,
          clientRequestHash: input.clientRequest.requestHash,
          createdAt: now,
          updatedAt: now
        })
        .returning();
      if (!row) {
        throw new Error("Prayer request insert returned no row.");
      }
      const created = adminPrayerFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(created));
      return { status: "created" as const, value: created };
    });
  }

  async updateAdmin(
    id: string,
    input: AdminPrayerRequestUpdateRequest & {
      moderatedByAdminUserId?: string | null;
    },
    audit: AuditLogBuilder<PrayerModerationChange>,
    notify?: NotificationIntentBuilder<PrayerModerationChange>
  ): Promise<AdminPrayerRequest | null> {
    return this.db.transaction(async (transaction) => {
      const [currentRow] = await transaction
        .select()
        .from(prayerRequests)
        .where(eq(prayerRequests.id, id))
        .for("update");
      if (!currentRow) {
        return null;
      }
      const existing = adminPrayerFromRow(currentRow);
      const visibility = input.visibility ?? existing.visibility;
      const moderationChanged = isModerationChange(input);
      const [updated] = await transaction
        .update(prayerRequests)
        .set({
          visibility,
          groupId:
            visibility === "group" ? input.groupId ?? existing.groupId : null,
          status: input.status ?? existing.status,
          moderationNote: input.moderationNote ?? existing.moderationNote,
          moderatedAt: moderationChanged
            ? new Date()
            : existing.moderatedAt
              ? new Date(existing.moderatedAt)
              : null,
          moderatedByAdminUserId: moderationChanged
            ? input.moderatedByAdminUserId ?? null
            : existing.moderatedByAdminUserId,
          updatedAt: new Date()
        })
        .where(eq(prayerRequests.id, id))
        .returning();
      if (!updated) {
        return null;
      }
      const change = { before: existing, after: adminPrayerFromRow(updated) };
      const intent = notify?.(change);
      if (intent) {
        await postgresNotificationOutbox(transaction).queue(intent);
      }
      await new PostgresAuditRepository(transaction).record(audit(change));
      return change.after;
    });
  }

  async delete(
    id: string,
    audit: AuditLogBuilder<AdminPrayerRequest>
  ): Promise<boolean> {
    return this.db.transaction(async (transaction) => {
      const [deleted] = await transaction
        .delete(prayerRequests)
        .where(eq(prayerRequests.id, id))
        .returning();
      if (!deleted) {
        return false;
      }
      await new PostgresAuditRepository(transaction).record(
        audit(adminPrayerFromRow(deleted))
      );
      return true;
    });
  }
}

function isModerationChange(input: AdminPrayerRequestUpdateRequest) {
  return (
    input.status !== undefined ||
    input.visibility !== undefined ||
    input.groupId !== undefined ||
    input.moderationNote !== undefined
  );
}

type PrayerRequestRow = typeof prayerRequests.$inferSelect;

function publicPrayerFromRow(row: PrayerRequestRow): PrayerRequest {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    visibility: row.visibility,
    groupId: row.groupId,
    status: row.status,
    submitterName: row.submitterName,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

function adminPrayerFromRow(row: PrayerRequestRow): AdminPrayerRequest {
  return {
    ...publicPrayerFromRow(row),
    authorUserId: row.authorUserId,
    submitterEmail: row.submitterEmail,
    moderationNote: row.moderationNote,
    moderatedAt: row.moderatedAt?.toISOString() ?? null,
    moderatedByAdminUserId: row.moderatedByAdminUserId
  };
}

function sharedVisibilityFilter(query: MemberSharedPrayerRequestListQuery) {
  if (query.visibility === "private") {
    return null;
  }
  if (query.visibility === "group") {
    return query.groupId
      ? and(
          eq(prayerRequests.visibility, "group"),
          eq(prayerRequests.groupId, query.groupId)
        )
      : null;
  }
  if (query.visibility) {
    return eq(prayerRequests.visibility, query.visibility);
  }
  return query.groupId
    ? or(
        eq(prayerRequests.visibility, "public"),
        eq(prayerRequests.visibility, "members"),
        and(
          eq(prayerRequests.visibility, "group"),
          eq(prayerRequests.groupId, query.groupId)
        )
      )
    : or(
        eq(prayerRequests.visibility, "public"),
        eq(prayerRequests.visibility, "members")
      );
}

/**
 * The request the submitter's (null for guests) earlier submission with the
 * id made, or null. The unique (author, submission id) treats guests' null
 * author as one.
 */
async function findBySubmission(
  transaction: AppTransaction,
  input: PrayerRequestCreateRecord
) {
  const [row] = await transaction
    .select()
    .from(prayerRequests)
    .where(
      and(
        input.authorUserId === null
          ? isNull(prayerRequests.authorUserId)
          : eq(prayerRequests.authorUserId, input.authorUserId),
        eq(prayerRequests.clientRequestId, input.clientRequest.id)
      )
    )
    .limit(1);
  return row ?? null;
}
