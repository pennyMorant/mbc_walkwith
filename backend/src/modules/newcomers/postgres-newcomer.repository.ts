import type {
  NewcomerFollowUp,
  NewcomerListQuery,
  NewcomerProfile,
  NewcomerUpdateRequest
} from "@mbc/api-contracts";
import { and, desc, eq, or } from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import type { AppDb } from "../../shared/db/client.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import { createForClientRequest } from "../../shared/db/client_request_create.js";
import { lockClientRequest } from "../../shared/db/client_request_lock.js";
import {
  newcomerFollowUps,
  newcomerProfiles
} from "../../shared/db/schema/newcomers.js";
import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import {
  decodeListCursor,
  listPageFromRows,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type {
  AuditLogBuilder,
  AuditLogInput
} from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import type {
  NewcomerCreateRecord,
  NewcomerFollowUpAttempt,
  NewcomerRepository,
  NewcomerStatus,
  NewcomerUpdateAttempt
} from "./newcomer.repository.js";
import type { NewcomerFollowUpCreateRecord } from "./newcomer_client_request.js";

export class PostgresNewcomerRepository implements NewcomerRepository {
  constructor(private readonly db: AppDb) {}

  async list(query: NewcomerListQuery): Promise<ListPage<NewcomerProfile>> {
    const filters = [
      query.status ? eq(newcomerProfiles.status, query.status) : undefined,
      query.assigneeAdminUserId
        ? eq(newcomerProfiles.assigneeAdminUserId, query.assigneeAdminUserId)
        : undefined,
      query.query
        ? or(
            containsText(newcomerProfiles.displayName, query.query),
            containsText(newcomerProfiles.email, query.query),
            containsText(newcomerProfiles.phone, query.query),
            containsText(newcomerProfiles.source, query.query),
            containsText(newcomerProfiles.interest, query.query),
            containsText(newcomerProfiles.assigneeName, query.query)
          )
        : undefined,
      afterListCursor(
        newcomerProfiles.updatedAt,
        newcomerProfiles.id,
        query.cursor ? decodeListCursor(query.cursor) : null
      )
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(newcomerProfiles)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(newcomerProfiles.updatedAt), desc(newcomerProfiles.id))
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.updatedAt, id: row.id }),
      profileFromRow
    );
  }

  async getById(id: string): Promise<NewcomerProfile | null> {
    const [row] = await this.db
      .select()
      .from(newcomerProfiles)
      .where(eq(newcomerProfiles.id, id))
      .limit(1);
    return row ? profileFromRow(row) : null;
  }

  async create(
    input: NewcomerCreateRecord,
    audit: AuditLogBuilder<NewcomerProfile>
  ): Promise<ClientRequestResult<NewcomerProfile>> {
    return this.db.transaction(async (transaction) => {
      // Copies of one submission in flight at once wait here, and each
      // later one finds the first's profile once it commits.
      await lockClientRequest(
        transaction,
        "newcomer.submit",
        input.clientRequest.id
      );
      const [earlier] = await transaction
        .select()
        .from(newcomerProfiles)
        .where(eq(newcomerProfiles.clientRequestId, input.clientRequest.id))
        .limit(1);
      if (earlier) {
        return {
          status: "earlier" as const,
          value: profileFromRow(earlier),
          requestHash: earlier.clientRequestHash
        };
      }
      const now = new Date();
      const [row] = await transaction
        .insert(newcomerProfiles)
        .values({
          externalUserId: input.externalUserId,
          displayName: input.displayName,
          email: input.email,
          phone: input.phone,
          preferredLanguage: input.preferredLanguage,
          source: input.source,
          interest: input.interest,
          clientRequestId: input.clientRequest.id,
          clientRequestHash: input.clientRequest.requestHash,
          createdAt: now,
          updatedAt: now
        })
        .returning();
      if (!row) {
        throw new Error("Newcomer profile insert returned no row.");
      }
      const newcomer = profileFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(newcomer));
      return { status: "created" as const, value: newcomer };
    });
  }

  async update(
    id: string,
    input: NewcomerUpdateRequest,
    audit: AuditLogBuilder<NewcomerUpdateAttempt>
  ): Promise<NewcomerProfile | null> {
    return this.db.transaction(async (transaction) => {
      const [existing] = await transaction
        .select()
        .from(newcomerProfiles)
        .where(eq(newcomerProfiles.id, id))
        .for("update");
      if (!existing) {
        return null;
      }
      const [updated] = await transaction
        .update(newcomerProfiles)
        .set(newcomerUpdateValues(input))
        .where(eq(newcomerProfiles.id, id))
        .returning();
      if (!updated) {
        throw new Error("Newcomer profile update returned no row.");
      }
      const after = profileFromRow(updated);
      await new PostgresAuditRepository(transaction).record(
        audit({ before: profileFromRow(existing), after })
      );
      return after;
    });
  }

  async listFollowUps(newcomerId: string): Promise<NewcomerFollowUp[]> {
    const rows = await this.db
      .select()
      .from(newcomerFollowUps)
      .where(eq(newcomerFollowUps.newcomerId, newcomerId))
      .orderBy(desc(newcomerFollowUps.createdAt));
    return rows.map(followUpFromRow);
  }

  async createFollowUp(
    input: NewcomerFollowUpCreateRecord,
    nextStatus: (current: NewcomerStatus) => NewcomerStatus | null,
    audit: (attempt: NewcomerFollowUpAttempt) => AuditLogInput[]
  ): Promise<ClientRequestResult<NewcomerFollowUp> | null> {
    const { clientRequest, newcomerId, ...details } = input;
    const now = new Date();
    return this.db.transaction((transaction) =>
      createForClientRequest(transaction, {
        table: newcomerFollowUps,
        within: eq(newcomerFollowUps.newcomerId, newcomerId),
        request: clientRequest,
        toRecord: followUpFromRow,
        create: async (requestValues) => {
          // The row lock keeps the status the next one is chosen from: a
          // change made at the same time waits, or was already read here.
          const [newcomer] = await transaction
            .select()
            .from(newcomerProfiles)
            .where(eq(newcomerProfiles.id, newcomerId))
            .for("update");
          if (!newcomer) {
            return null;
          }
          const [row] = await transaction
            .insert(newcomerFollowUps)
            .values({
              ...details,
              ...requestValues,
              newcomerId,
              plannedAt: details.plannedAt ? new Date(details.plannedAt) : null,
              completedAt:
                details.status === "completed"
                  ? new Date(details.completedAt ?? now)
                  : null
            })
            .returning();
          if (!row) {
            throw new Error("Failed to create newcomer follow-up.");
          }
          const status = nextStatus(newcomer.status);
          const [moved] = status
            ? await transaction
                .update(newcomerProfiles)
                .set({ status, updatedAt: now })
                .where(eq(newcomerProfiles.id, newcomerId))
                .returning()
            : [];
          const followUp = followUpFromRow(row);
          await new PostgresAuditRepository(transaction).recordAll(
            audit({
              followUp,
              before: profileFromRow(newcomer),
              after: profileFromRow(moved ?? newcomer)
            })
          );
          return followUp;
        }
      })
    );
  }
}

export function newcomerUpdateValues(input: NewcomerUpdateRequest) {
  const values: Partial<typeof newcomerProfiles.$inferInsert> = {
    updatedAt: new Date()
  };
  if (input.linkedMemberUserId !== undefined) {
    values.linkedMemberUserId = input.linkedMemberUserId;
  }
  if (input.preferredLanguage !== undefined) {
    values.preferredLanguage = input.preferredLanguage.trim();
  }
  if (input.interest !== undefined) {
    values.interest = input.interest.trim();
  }
  if (input.status !== undefined) {
    values.status = input.status;
  }
  if (input.assigneeAdminUserId !== undefined) {
    values.assigneeAdminUserId = input.assigneeAdminUserId;
  }
  if (input.assigneeName !== undefined) {
    values.assigneeName = input.assigneeName.trim();
  }
  if (input.nextFollowUpAt !== undefined) {
    values.nextFollowUpAt = input.nextFollowUpAt
      ? new Date(input.nextFollowUpAt)
      : null;
  }
  if (input.conversionStatus !== undefined) {
    values.conversionStatus = input.conversionStatus;
  }
  return values;
}

type NewcomerProfileRow = typeof newcomerProfiles.$inferSelect;
type NewcomerFollowUpRow = typeof newcomerFollowUps.$inferSelect;

function profileFromRow(row: NewcomerProfileRow): NewcomerProfile {
  return {
    id: row.id,
    externalUserId: row.externalUserId,
    linkedMemberUserId: row.linkedMemberUserId,
    displayName: row.displayName,
    email: row.email,
    phone: row.phone,
    preferredLanguage: row.preferredLanguage,
    source: row.source,
    interest: row.interest,
    status: row.status,
    assigneeAdminUserId: row.assigneeAdminUserId,
    assigneeName: row.assigneeName,
    nextFollowUpAt: row.nextFollowUpAt?.toISOString() ?? null,
    conversionStatus: row.conversionStatus,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

function followUpFromRow(row: NewcomerFollowUpRow): NewcomerFollowUp {
  return {
    id: row.id,
    newcomerId: row.newcomerId,
    authorAdminUserId: row.authorAdminUserId,
    authorName: row.authorName,
    note: row.note,
    status: row.status,
    plannedAt: row.plannedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString()
  };
}
