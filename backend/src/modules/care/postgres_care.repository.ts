import type {
  CareFollowUp,
  CareRequestAdmin,
  CareRequestListQuery,
  CareRequestSummary,
  MemberCareRequestListQuery
} from "@mbc/api-contracts";
import {
  and,
  desc,
  eq,
  inArray,
  or,
  sql,
  type SQL
} from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import type { AppDb, AppTransaction } from "../../shared/db/client.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import { lockClientRequest } from "../../shared/db/client_request_lock.js";
import { careFollowUps, careRequests } from "../../shared/db/schema/care.js";
import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import {
  decodeListCursor,
  listPageFromRows,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import type { CareRequestScope } from "./care_access_rules.js";
import type {
  CareFollowUpAuditBuilder,
  CareFollowUpCreateInput,
  CareRepository,
  CareRequestCreateInput,
  CareRequestRecord,
  CareRequestUpdateAttempt,
  CareRequestUpdateInput,
  CareRequestStatusTransition
} from "./care.repository.js";

export class PostgresCareRepository implements CareRepository {
  constructor(private readonly db: AppDb) {}

  async list(
    query: CareRequestListQuery,
    scope: CareRequestScope
  ): Promise<ListPage<CareRequestAdmin>> {
    return this.selectRequests(
      query,
      adminListItemFromRow,
      inCareRequestScope(scope)
    );
  }

  async listForUser(
    userId: string,
    query: MemberCareRequestListQuery
  ): Promise<ListPage<CareRequestSummary>> {
    return this.selectRequests({ ...query, userId }, summaryFromRow);
  }

  async getById(id: string): Promise<CareRequestAdmin | null> {
    const [row] = await this.db
      .select()
      .from(careRequests)
      .where(eq(careRequests.id, id))
      .limit(1);
    return row ? this.adminFromRow(row) : null;
  }

  async create(
    input: CareRequestCreateInput,
    audit: AuditLogBuilder<CareRequestSummary>
  ): Promise<ClientRequestResult<CareRequestSummary>> {
    return this.db.transaction(async (transaction) => {
      // Copies of one submission in flight at once wait here, and each
      // later one finds the first's request once it commits.
      await lockClientRequest(
        transaction,
        "care.request",
        input.clientRequest.id
      );
      const earlier = await findBySubmission(transaction, input);
      if (earlier) {
        return {
          status: "earlier" as const,
          value: summaryFromRow(earlier),
          requestHash: earlier.clientRequestHash
        };
      }
      const [row] = await transaction
        .insert(careRequests)
        .values({
          userId: input.userId,
          memberDisplayName: input.memberDisplayName,
          memberEmail: input.memberEmail,
          title: input.title.trim(),
          body: input.body.trim(),
          privacyLevel: input.privacyLevel,
          clientRequestId: input.clientRequest.id,
          clientRequestHash: input.clientRequest.requestHash,
          updatedAt: new Date()
        })
        .returning();
      if (!row) {
        throw new Error("Care request insert returned no row.");
      }
      const request = summaryFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(request));
      return { status: "created" as const, value: request };
    });
  }

  async update(
    id: string,
    input: CareRequestUpdateInput,
    expectedVersion: number,
    audit: AuditLogBuilder<CareRequestUpdateAttempt>
  ): Promise<CareRequestAdmin | null> {
    const row = await this.db.transaction(async (transaction) => {
      const [existing] = await transaction
        .select()
        .from(careRequests)
        .where(
          and(
            eq(careRequests.id, id),
            eq(careRequests.version, expectedVersion)
          )
        )
        .for("update");
      if (!existing) {
        return null;
      }
      const [updated] = await transaction
        .update(careRequests)
        .set({
          status: input.status ?? existing.status,
          privacyLevel: input.privacyLevel ?? existing.privacyLevel,
          assigneeAdminUserId:
            input.assigneeAdminUserId === undefined
              ? existing.assigneeAdminUserId
              : input.assigneeAdminUserId,
          assigneeName:
            input.assigneeName === undefined
              ? existing.assigneeName
              : input.assigneeName.trim(),
          nextFollowUpAt:
            input.nextFollowUpAt === undefined
              ? existing.nextFollowUpAt
              : input.nextFollowUpAt
                ? new Date(input.nextFollowUpAt)
                : null,
          internalNote:
            input.internalNote === undefined
              ? existing.internalNote
              : input.internalNote.trim(),
          version: sql`${careRequests.version} + 1`,
          updatedAt: new Date()
        })
        .where(eq(careRequests.id, id))
        .returning();
      if (!updated) {
        return null;
      }
      await new PostgresAuditRepository(transaction).record(
        audit({
          before: recordFromRow(existing),
          after: recordFromRow(updated)
        })
      );
      return updated;
    });
    return row ? this.adminFromRow(row) : null;
  }

  async listFollowUps(careRequestId: string): Promise<CareFollowUp[]> {
    const rows = await this.db
      .select()
      .from(careFollowUps)
      .where(eq(careFollowUps.careRequestId, careRequestId))
      .orderBy(desc(careFollowUps.createdAt));
    return rows.map(followUpFromRow);
  }

  async createFollowUp(
    input: CareFollowUpCreateInput,
    expectedRequestVersion: number,
    transition: CareRequestStatusTransition | undefined,
    audit: CareFollowUpAuditBuilder
  ): Promise<ClientRequestResult<CareFollowUp> | null> {
    const now = new Date();
    const completedAt =
      input.status === "completed" ? new Date(input.completedAt ?? now) : null;
    return this.db.transaction(async (transaction) => {
      // The row lock serializes the request's follow-ups, so copies of one
      // submission in flight at once find the first's follow-up.
      const [request] = await transaction
        .select()
        .from(careRequests)
        .where(eq(careRequests.id, input.careRequestId))
        .for("update");
      if (!request) {
        return null;
      }
      const [earlier] = await transaction
        .select()
        .from(careFollowUps)
        .where(
          and(
            eq(careFollowUps.careRequestId, input.careRequestId),
            eq(careFollowUps.clientRequestId, input.clientRequest.id)
          )
        )
        .limit(1);
      if (earlier?.clientRequestHash) {
        return {
          status: "earlier" as const,
          value: followUpFromRow(earlier),
          requestHash: earlier.clientRequestHash
        };
      }
      if (request.version !== expectedRequestVersion) {
        return null;
      }
      const [created] = await transaction
        .insert(careFollowUps)
        .values({
          careRequestId: input.careRequestId,
          authorAdminUserId: input.authorAdminUserId,
          authorName: input.authorName,
          note: input.note.trim(),
          status: input.status,
          plannedAt: input.plannedAt ? new Date(input.plannedAt) : null,
          completedAt,
          clientRequestId: input.clientRequest.id,
          clientRequestHash: input.clientRequest.requestHash
        })
        .returning();
      if (!created) {
        throw new Error("Failed to create care follow-up.");
      }
      const [advanced] = transition
        ? await transaction
            .update(careRequests)
            .set({
              status: transition.nextStatus,
              version: sql`${careRequests.version} + 1`,
              updatedAt: now
            })
            .where(
              and(
                eq(careRequests.id, input.careRequestId),
                eq(careRequests.status, transition.expectedStatus)
              )
            )
            .returning()
        : [];
      const followUp = followUpFromRow(created);
      await new PostgresAuditRepository(transaction).recordAll(
        audit({
          followUp,
          before: recordFromRow(request),
          after: recordFromRow(advanced ?? request)
        })
      );
      return { status: "created" as const, value: followUp };
    });
  }

  private async selectRequests<Item>(
    query: CareRequestListQuery,
    toItem: (row: typeof careRequests.$inferSelect) => Item,
    scope?: SQL
  ): Promise<ListPage<Item>> {
    const filters = [
      scope,
      query.status ? eq(careRequests.status, query.status) : undefined,
      query.userId ? eq(careRequests.userId, query.userId) : undefined,
      query.query
        ? or(
            containsText(careRequests.title, query.query),
            containsText(careRequests.memberDisplayName, query.query),
            containsText(careRequests.memberEmail, query.query),
            containsText(careRequests.assigneeName, query.query)
          )
        : undefined,
      afterListCursor(
        careRequests.updatedAt,
        careRequests.id,
        query.cursor ? decodeListCursor(query.cursor) : null
      )
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(careRequests)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(careRequests.updatedAt), desc(careRequests.id))
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.updatedAt, id: row.id }),
      toItem
    );
  }

  private async adminFromRow(
    row: typeof careRequests.$inferSelect
  ): Promise<CareRequestAdmin> {
    return {
      ...recordFromRow(row),
      followUps: await this.listFollowUps(row.id)
    };
  }
}

type CareRequestRow = typeof careRequests.$inferSelect;
type CareFollowUpRow = typeof careFollowUps.$inferSelect;

/** `isInCareRequestScope` as a query condition. */
function inCareRequestScope(scope: CareRequestScope) {
  return or(
    inArray(careRequests.privacyLevel, [...scope.privacyLevels]),
    and(
      eq(careRequests.privacyLevel, "assigned_team"),
      eq(careRequests.assigneeAdminUserId, scope.adminUserId)
    )
  );
}

function adminListItemFromRow(row: CareRequestRow): CareRequestAdmin {
  return { ...recordFromRow(row), followUps: [] };
}

function recordFromRow(row: CareRequestRow): CareRequestRecord {
  return {
    ...summaryFromRow(row),
    assigneeAdminUserId: row.assigneeAdminUserId,
    internalNote: row.internalNote
  };
}

/** The request the member's earlier submission with the id made, or null. */
async function findBySubmission(
  transaction: AppTransaction,
  input: CareRequestCreateInput
) {
  const [row] = await transaction
    .select()
    .from(careRequests)
    .where(
      and(
        eq(careRequests.userId, input.userId),
        eq(careRequests.clientRequestId, input.clientRequest.id)
      )
    )
    .limit(1);
  return row ?? null;
}

function summaryFromRow(row: CareRequestRow): CareRequestSummary {
  return {
    id: row.id,
    userId: row.userId,
    memberDisplayName: row.memberDisplayName,
    memberEmail: row.memberEmail,
    title: row.title,
    body: row.body,
    status: row.status,
    privacyLevel: row.privacyLevel,
    assigneeName: row.assigneeName,
    nextFollowUpAt: row.nextFollowUpAt?.toISOString() ?? null,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

function followUpFromRow(row: CareFollowUpRow): CareFollowUp {
  return {
    id: row.id,
    careRequestId: row.careRequestId,
    authorAdminUserId: row.authorAdminUserId,
    authorName: row.authorName,
    note: row.note,
    status: row.status,
    plannedAt: row.plannedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString()
  };
}
