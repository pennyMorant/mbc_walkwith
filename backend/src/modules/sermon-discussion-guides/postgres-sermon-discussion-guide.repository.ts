import { sermonDiscussionGuideSchema } from "@mbc/api-contracts";
import type {
  SermonDiscussionGuide,
  SermonDiscussionResponse
} from "@mbc/api-contracts";
import { and, desc, eq } from "drizzle-orm";

import type { AppDb, AppDbOrTransaction } from "../../shared/db/client.js";
import { lockClientRequest } from "../../shared/db/client_request_lock.js";
import {
  sermonDiscussionGuides,
  sermonDiscussionResponses
} from "../../shared/db/schema/sermon_discussion_guides.js";
import { sermons } from "../../shared/db/schema/sermons.js";
import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import {
  type SermonDiscussionContent,
  type SermonDiscussionGuideRepository
} from "./sermon-discussion-guide.repository.js";
import type { SermonDiscussionResponseCreateRecord } from "./sermon_discussion_response_client_request.js";

export class PostgresSermonDiscussionGuideRepository
  implements SermonDiscussionGuideRepository
{
  constructor(private readonly db: AppDb) {}

  async getBySermonId(sermonId: string): Promise<SermonDiscussionGuide | null> {
    return latestOfSermon(this.db, sermonId);
  }

  async getGuideById(id: string): Promise<SermonDiscussionGuide | null> {
    const [row] = await this.db
      .select()
      .from(sermonDiscussionGuides)
      .where(eq(sermonDiscussionGuides.id, id))
      .limit(1);
    return row ? guideFromRow(row) : null;
  }

  async save(
    sermonId: string,
    expectedRevision: number | null,
    content: SermonDiscussionContent,
    audit: AuditLogBuilder<SermonDiscussionGuide>
  ): Promise<SermonDiscussionGuide | null> {
    return this.db.transaction(async (transaction) => {
      // The sermon's lock keeps two first saves from making two discussions.
      const [sermon] = await transaction
        .select({ id: sermons.id })
        .from(sermons)
        .where(eq(sermons.id, sermonId))
        .for("update");
      if (!sermon) {
        return null;
      }
      const existing = await latestOfSermon(transaction, sermonId);
      if ((existing?.revision ?? null) !== expectedRevision) {
        return null;
      }
      const now = new Date();
      const [row] = existing
        ? await transaction
            .update(sermonDiscussionGuides)
            .set({
              ...content,
              revision: existing.revision + 1,
              updatedAt: now
            })
            .where(eq(sermonDiscussionGuides.id, existing.id))
            .returning()
        : await transaction
            .insert(sermonDiscussionGuides)
            .values({
              ...content,
              sermonId,
              updatedAt: now
            })
            .returning();
      if (!row) {
        throw new Error("Failed to save the sermon discussion.");
      }
      const guide = guideFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(guide));
      return guide;
    });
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

}

async function latestOfSermon(
  db: AppDbOrTransaction,
  sermonId: string
): Promise<SermonDiscussionGuide | null> {
  const [row] = await db
    .select()
    .from(sermonDiscussionGuides)
    .where(eq(sermonDiscussionGuides.sermonId, sermonId))
    .orderBy(desc(sermonDiscussionGuides.updatedAt))
    .limit(1);
  return row ? guideFromRow(row) : null;
}

function guideFromRow(
  row: typeof sermonDiscussionGuides.$inferSelect
): SermonDiscussionGuide {
  return sermonDiscussionGuideSchema.parse({
    id: row.id,
    sermonId: row.sermonId,
    revision: row.revision,
    questions: row.questions,
    actionSteps: row.actionSteps,
    prayerPrompts: row.prayerPrompts,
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
