import { sermonDiscussionGuideSchema } from "@mbc/api-contracts";
import type {
  SermonDiscussionGuide,
  SermonDiscussionGuideListQuery,
  SermonDiscussionGuideUpdateRequest,
  SermonDiscussionResponse,
  SermonDiscussionResponseListQuery
} from "@mbc/api-contracts";
import { and, desc, eq, or } from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import type { AppDb } from "../../shared/db/client.js";
import { lockClientRequest } from "../../shared/db/client_request_lock.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import {
  sermonDiscussionGuides,
  sermonDiscussionResponses
} from "../../shared/db/schema/sermon_discussion_guides.js";
import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
import {
  decodeListCursor,
  listPageFromRows,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import {
  SermonDiscussionPublicGuideConflictError,
  type SermonDiscussionGuideDraft,
  type SermonDiscussionGuideRepository
} from "./sermon-discussion-guide.repository.js";
import type { SermonDiscussionResponseCreateRecord } from "./sermon_discussion_response_client_request.js";

const publicPublishedConstraint =
  "uq_sermon_discussion_guides_public_published";

export class PostgresSermonDiscussionGuideRepository
  implements SermonDiscussionGuideRepository
{
  constructor(private readonly db: AppDb) {}

  async listGuides(
    query: SermonDiscussionGuideListQuery
  ): Promise<ListPage<SermonDiscussionGuide>> {
    const filters = [
      query.sermonId
        ? eq(sermonDiscussionGuides.sermonId, query.sermonId)
        : undefined,
      query.status
        ? eq(sermonDiscussionGuides.status, query.status)
        : undefined,
      query.audienceType
        ? eq(sermonDiscussionGuides.audienceType, query.audienceType)
        : undefined,
      query.query
        ? or(
            containsText(sermonDiscussionGuides.title, query.query),
            containsText(sermonDiscussionGuides.summary, query.query)
          )
        : undefined,
      afterListCursor(
        sermonDiscussionGuides.updatedAt,
        sermonDiscussionGuides.id,
        query.cursor ? decodeListCursor(query.cursor) : null
      )
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(sermonDiscussionGuides)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(sermonDiscussionGuides.updatedAt), desc(sermonDiscussionGuides.id))
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.updatedAt, id: row.id }),
      guideFromRow
    );
  }

  async getGuideById(id: string): Promise<SermonDiscussionGuide | null> {
    const [row] = await this.db
      .select()
      .from(sermonDiscussionGuides)
      .where(eq(sermonDiscussionGuides.id, id))
      .limit(1);
    return row ? guideFromRow(row) : null;
  }

  async getPublishedGuideBySermonId(
    sermonId: string
  ): Promise<SermonDiscussionGuide | null> {
    const [row] = await this.db
      .select()
      .from(sermonDiscussionGuides)
      .where(
        and(
          eq(sermonDiscussionGuides.sermonId, sermonId),
          eq(sermonDiscussionGuides.status, "published"),
          eq(sermonDiscussionGuides.audienceType, "public")
        )
      )
      .limit(1);
    return row ? guideFromRow(row) : null;
  }

  async createGuide(
    draft: SermonDiscussionGuideDraft,
    clientRequest: ClientRequest,
    assertAllowed: () => void,
    audit: AuditLogBuilder<SermonDiscussionGuide>
  ): Promise<ClientRequestResult<SermonDiscussionGuide>> {
    return this.db.transaction(async (transaction) => {
      // Copies of one submission in flight at once wait here, and each
      // later one finds the first's guide once it commits.
      await lockClientRequest(
        transaction,
        "sermon_discussion_guide.create",
        clientRequest.id
      );
      const [earlier] = await transaction
        .select()
        .from(sermonDiscussionGuides)
        .where(eq(sermonDiscussionGuides.clientRequestId, clientRequest.id))
        .limit(1);
      if (earlier) {
        return {
          status: "earlier" as const,
          value: guideFromRow(earlier),
          requestHash: earlier.clientRequestHash
        };
      }
      assertAllowed();
      const now = new Date();
      const [row] = await transaction
        .insert(sermonDiscussionGuides)
        .values({
          ...draft,
          revision: 0,
          clientRequestId: clientRequest.id,
          clientRequestHash: clientRequest.requestHash,
          publishedAt: draft.status === "published" ? now : null,
          updatedAt: now
        })
        .returning();
      if (!row) {
        throw new Error("Failed to create sermon discussion guide.");
      }
      const guide = guideFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(guide));
      return { status: "created" as const, value: guide };
    });
  }

  async updateGuide(
    id: string,
    input: SermonDiscussionGuideUpdateRequest,
    audit: AuditLogBuilder<SermonDiscussionGuide>
  ): Promise<SermonDiscussionGuide | null> {
    let sermonId = "";
    try {
      return await this.db.transaction(async (transaction) => {
        const [existingRow] = await transaction
          .select()
          .from(sermonDiscussionGuides)
          .where(
            and(
              eq(sermonDiscussionGuides.id, id),
              eq(sermonDiscussionGuides.revision, input.expectedRevision)
            )
          )
          .for("update");
        if (!existingRow) {
          return null;
        }
        sermonId = existingRow.sermonId;
        const [row] = await transaction
          .update(sermonDiscussionGuides)
          .set(guideUpdateValues(guideFromRow(existingRow), input))
          .where(eq(sermonDiscussionGuides.id, id))
          .returning();
        if (!row) {
          throw new Error("Sermon discussion guide update returned no row.");
        }
        const guide = guideFromRow(row);
        await new PostgresAuditRepository(transaction).record(audit(guide));
        return guide;
      });
    } catch (error) {
      if (isPublicPublishedConstraintViolation(error)) {
        throw new SermonDiscussionPublicGuideConflictError(sermonId);
      }
      throw error;
    }
  }

  async listResponses(
    query: SermonDiscussionResponseListQuery
  ): Promise<ListPage<SermonDiscussionResponse>> {
    const filters = [
      query.guideId
        ? eq(sermonDiscussionResponses.guideId, query.guideId)
        : undefined,
      query.status
        ? eq(sermonDiscussionResponses.status, query.status)
        : undefined,
      query.userType
        ? eq(sermonDiscussionResponses.userType, query.userType)
        : undefined,
      afterListCursor(
        sermonDiscussionResponses.updatedAt,
        sermonDiscussionResponses.id,
        query.cursor ? decodeListCursor(query.cursor) : null
      )
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(sermonDiscussionResponses)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(sermonDiscussionResponses.updatedAt), desc(sermonDiscussionResponses.id))
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.updatedAt, id: row.id }),
      responseFromRow
    );
  }

  async createResponse(
    record: SermonDiscussionResponseCreateRecord,
    validate: (guide: SermonDiscussionGuide) => void
  ): Promise<ClientRequestResult<SermonDiscussionResponse> | null> {
    const { clientRequest, viewer, ...details } = record;
    return this.db.transaction(async (transaction) => {
      // Copies of one submission in flight at once wait here, and each
      // later one finds the first's response once it commits.
      await lockClientRequest(
        transaction,
        "sermon_discussion_response",
        clientRequest.id
      );
      const [earlier] = await transaction
        .select()
        .from(sermonDiscussionResponses)
        .where(
          and(
            eq(sermonDiscussionResponses.userType, viewer.userType),
            eq(sermonDiscussionResponses.userId, viewer.userId),
            eq(sermonDiscussionResponses.clientRequestId, clientRequest.id)
          )
        )
        .limit(1);
      if (earlier) {
        return {
          status: "earlier" as const,
          value: responseFromRow(earlier),
          requestHash: earlier.clientRequestHash
        };
      }
      // Shared: responses do not wait for each other, only for a change to
      // the guide, which in turn waits for them.
      const [guideRow] = await transaction
        .select()
        .from(sermonDiscussionGuides)
        .where(eq(sermonDiscussionGuides.id, details.guideId))
        .for("share");
      if (!guideRow) {
        return null;
      }
      validate(guideFromRow(guideRow));
      const now = new Date();
      const [row] = await transaction
        .insert(sermonDiscussionResponses)
        .values({
          ...details,
          userType: viewer.userType,
          userId: viewer.userId,
          clientRequestId: clientRequest.id,
          clientRequestHash: clientRequest.requestHash,
          createdAt: now,
          updatedAt: now
        })
        .returning();
      if (!row) {
        throw new Error("Failed to create sermon discussion response.");
      }
      return { status: "created" as const, value: responseFromRow(row) };
    });
  }

  async hideResponse(
    id: string,
    audit: AuditLogBuilder<SermonDiscussionResponse>
  ): Promise<SermonDiscussionResponse | null> {
    return this.db.transaction(async (transaction) => {
      const [row] = await transaction
        .update(sermonDiscussionResponses)
        .set({ status: "hidden", updatedAt: new Date() })
        .where(
          and(
            eq(sermonDiscussionResponses.id, id),
            eq(sermonDiscussionResponses.status, "shared_with_group")
          )
        )
        .returning();
      if (!row) {
        return null;
      }
      const response = responseFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(response));
      return response;
    });
  }
}

function guideUpdateValues(
  existing: SermonDiscussionGuide,
  input: SermonDiscussionGuideUpdateRequest
) {
  const nextStatus = input.status ?? existing.status;
  const now = new Date();
  return {
    revision: existing.revision + 1,
    sourceLocale: input.sourceLocale ?? existing.sourceLocale,
    title: input.title === undefined ? existing.title : input.title.trim(),
    summary:
      input.summary === undefined ? existing.summary : input.summary.trim(),
    status: nextStatus,
    audienceType: input.audienceType ?? existing.audienceType,
    audienceId:
      input.audienceId === undefined
        ? existing.audienceId
        : (input.audienceId ?? null),
    questions: input.questions ?? existing.questions,
    actionSteps: input.actionSteps ?? existing.actionSteps,
    prayerPrompts: input.prayerPrompts ?? existing.prayerPrompts,
    generatedMetadata: input.generatedMetadata ?? existing.generatedMetadata,
    publishedAt:
      nextStatus === "published"
        ? existing.publishedAt
          ? new Date(existing.publishedAt)
          : now
        : null,
    updatedAt: now
  };
}

function guideFromRow(
  row: typeof sermonDiscussionGuides.$inferSelect
): SermonDiscussionGuide {
  return sermonDiscussionGuideSchema.parse({
    id: row.id,
    sermonId: row.sermonId,
    revision: row.revision,
    sourceLocale: row.sourceLocale as SermonDiscussionGuide["sourceLocale"],
    title: row.title,
    summary: row.summary,
    status: row.status,
    audienceType: row.audienceType,
    audienceId: row.audienceId,
    questions: row.questions,
    actionSteps: row.actionSteps,
    prayerPrompts: row.prayerPrompts,
    generatedMetadata: row.generatedMetadata,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  });
}

function responseFromRow(
  row: typeof sermonDiscussionResponses.$inferSelect
): SermonDiscussionResponse {
  return {
    id: row.id,
    guideId: row.guideId,
    questionId: row.questionId,
    userType: row.userType,
    userId: row.userId,
    status: row.status,
    content: row.content,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

function isPublicPublishedConstraintViolation(error: unknown): boolean {
  let current = error;
  for (let depth = 0; depth < 4; depth += 1) {
    if (!current || typeof current !== "object") {
      return false;
    }
    const record = current as Record<string, unknown>;
    if (
      record.code === "23505" &&
      record.constraint === publicPublishedConstraint
    ) {
      return true;
    }
    current = record.cause;
  }
  return false;
}
