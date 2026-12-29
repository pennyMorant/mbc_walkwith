import type {
  Sermon,
  SermonListQuery,
  SermonRecommendationQuery,
  SermonStatus,
  UpdateSermonRequest
} from "@mbc/api-contracts";
import { asc, count, desc, eq, inArray, sql } from "drizzle-orm";

import type { AppDb } from "../../shared/db/client.js";
import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
import { sermons } from "../../shared/db/schema/sermons.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import type { NotificationIntentBuilder } from "../notifications/notification_outbox.js";
import { postgresNotificationOutbox } from "../notifications/postgres_notification_outbox.js";
import type {
  SermonAudioInput,
  SermonAudioRecord,
  SermonListResult,
  SermonDraftInput,
  SermonRepository,
  SermonSummary,
  SermonUpdateOptions
} from "./sermon.repository.js";
import {
  loadSermonAggregate,
  replaceSermonChildren
} from "./postgres_sermon_aggregate.js";
import { lockSermonDraftRequest } from "./postgres_sermon_draft_requests.js";
import {
  discardSermonAudioCleanupCandidate,
  scheduleSermonAudioCleanup
} from "./postgres_sermon_audio_cleanup.js";
import {
  listSermonDiscoveryRows,
  rankedSermonRecommendationIds,
  readSermonDiscoveryFacets
} from "./postgres_sermon_discovery.js";

export class PostgresSermonRepository implements SermonRepository {
  constructor(private readonly db: AppDb) {}

  async list(query: SermonListQuery): Promise<SermonListResult> {
    const result = await listSermonDiscoveryRows(this.db, query);
    const loaded = await Promise.all(
      result.rows.map((row) => this.loadChildren(row))
    );
    return {
      sermons: loaded,
      nextCursor: result.nextCursor
    };
  }

  async countByStatus(status: SermonStatus): Promise<number> {
    const [row] = await this.db
      .select({ value: count() })
      .from(sermons)
      .where(eq(sermons.status, status));
    return Number(row?.value ?? 0);
  }

  async searchSummaries(query: string, limit: number): Promise<SermonSummary[]> {
    const result = await listSermonDiscoveryRows(this.db, { query, limit });
    return result.rows.map(sermonSummaryFromRow);
  }

  async listRecentlyUpdatedSummaries(limit: number): Promise<SermonSummary[]> {
    const rows = await this.db
      .select()
      .from(sermons)
      .orderBy(desc(sermons.updatedAt), asc(sermons.id))
      .limit(limit);
    return rows.map(sermonSummaryFromRow);
  }

  async getById(id: string): Promise<Sermon | null> {
    const [row] = await this.db
      .select()
      .from(sermons)
      .where(eq(sermons.id, id))
      .limit(1);
    return row ? this.loadChildren(row) : null;
  }

  async listByCoverMediaId(mediaId: string): Promise<SermonSummary[]> {
    const rows = await this.db
      .select()
      .from(sermons)
      .where(eq(sermons.coverMediaId, mediaId))
      .orderBy(desc(sermons.updatedAt), asc(sermons.id));
    return rows.map(sermonSummaryFromRow);
  }

  async createDraft(
    input: SermonDraftInput,
    clientRequest: ClientRequest,
    audit: AuditLogBuilder<Sermon>
  ): Promise<ClientRequestResult<Sermon>> {
    return this.db.transaction(async (transaction) => {
      const earlier = await lockSermonDraftRequest(
        transaction,
        clientRequest.id
      );
      if (earlier?.clientRequestHash) {
        return {
          status: "earlier" as const,
          value: await this.loadChildren(earlier, transaction),
          requestHash: earlier.clientRequestHash
        };
      }
      const now = new Date();
      const [row] = await transaction
        .insert(sermons)
        .values({
          title: input.title,
          speaker: input.speaker,
          sermonDate: dateFromInput(input.sermonDate, now),
          series: input.series ?? null,
          primaryReference: input.primaryReference ?? null,
          summary: input.summary ?? null,
          coverMediaId: input.coverMediaId ?? null,
          durationSeconds: 0,
          revision: 0,
          sourceLocale: input.sourceLocale,
          reviewMarkdown: input.reviewMarkdown ?? null,
          status: "draft",
          clientRequestId: clientRequest.id,
          clientRequestHash: clientRequest.requestHash,
          createdAt: now,
          updatedAt: now
        })
        .returning();
      if (!row) {
        throw new Error("Failed to create sermon draft.");
      }
      await replaceSermonChildren(transaction, row.id, input, now);
      const sermon = await this.loadChildren(row, transaction);
      return {
        status: "created" as const,
        value: await audited(transaction, audit, sermon)
      };
    });
  }

  async recommendations(query: SermonRecommendationQuery): Promise<Sermon[]> {
    const rankedIds = await rankedSermonRecommendationIds(this.db, query);
    if (rankedIds.length === 0) {
      return [];
    }

    const rows = await this.db
      .select()
      .from(sermons)
      .where(inArray(sermons.id, rankedIds));
    const loaded = await Promise.all(rows.map((row) => this.loadChildren(row)));
    const sermonsById = new Map(loaded.map((sermon) => [sermon.id, sermon]));
    return rankedIds.flatMap((id) => {
      const sermon = sermonsById.get(id);
      return sermon ? [sermon] : [];
    });
  }

  async discoveryFacets() {
    return readSermonDiscoveryFacets(this.db);
  }

  async update(
    id: string,
    input: UpdateSermonRequest,
    options: SermonUpdateOptions,
    audit: AuditLogBuilder<Sermon>,
    notify?: NotificationIntentBuilder<Sermon>
  ): Promise<Sermon | null> {
    return this.withLockedSermon(id, options, async (transaction, existing) => {
      const now = new Date();
      const nextStatus = input.status ?? existing.status;
      const [row] = await transaction
        .update(sermons)
        .set({
          title: input.title ?? existing.title,
          speaker: input.speaker ?? existing.speaker,
          sermonDate: dateFromInput(input.sermonDate, existing.sermonDate),
          series: input.series === undefined ? existing.series : input.series,
          primaryReference:
            input.primaryReference === undefined
              ? existing.primaryReference
              : input.primaryReference,
          summary: input.summary === undefined ? existing.summary : input.summary,
          coverMediaId:
            input.coverMediaId === undefined
              ? existing.coverMediaId
              : input.coverMediaId,
          durationSeconds: input.durationSeconds ?? existing.durationSeconds,
          revision: sql`${sermons.revision} + 1`,
          sourceLocale: input.sourceLocale ?? existing.sourceLocale,
          reviewMarkdown:
            input.reviewMarkdown === undefined
              ? existing.reviewMarkdown
              : input.reviewMarkdown,
          status: nextStatus,
          publishedAt: nextPublishedAt(existing.publishedAt, nextStatus),
          updatedAt: now
        })
        .where(eq(sermons.id, id))
        .returning();
      if (!row) {
        return null;
      }

      await replaceSermonChildren(transaction, id, input, now);
      const sermon = await this.loadChildren(row, transaction);
      return audited(transaction, audit, sermon, notify);
    });
  }

  async attachAudio(
    id: string,
    input: SermonAudioInput,
    options: SermonUpdateOptions,
    audit: AuditLogBuilder<Sermon>
  ): Promise<Sermon | null> {
    return this.withLockedSermon(id, options, async (transaction) => {
      const [row] = await transaction
        .update(sermons)
        .set({
          audioStoragePath: input.storagePath,
          audioUrl: input.url,
          audioFileName: input.fileName,
          audioMimeType: input.mimeType,
          audioSizeBytes: input.sizeBytes,
          audioStatus: "ready",
          audioUploadedAt: input.uploadedAt,
          durationSeconds: input.durationSeconds ?? 0,
          revision: sql`${sermons.revision} + 1`,
          updatedAt: new Date()
        })
        .where(eq(sermons.id, id))
        .returning();
      if (row && options.audioCleanup) {
        await scheduleSermonAudioCleanup(transaction, {
          sermonId: id,
          ...options.audioCleanup
        });
      }
      if (row && options.audioCleanupCandidateStoragePath) {
        await discardSermonAudioCleanupCandidate(
          transaction,
          options.audioCleanupCandidateStoragePath
        );
      }
      return row
        ? audited(transaction, audit, await this.loadChildren(row, transaction))
        : null;
    });
  }

  async removeAudio(
    id: string,
    options: SermonUpdateOptions,
    audit: AuditLogBuilder<Sermon>
  ): Promise<Sermon | null> {
    return this.withLockedSermon(id, options, async (transaction) => {
      const [row] = await transaction
        .update(sermons)
        .set({
          audioStoragePath: null,
          audioUrl: null,
          audioFileName: null,
          audioMimeType: null,
          audioSizeBytes: 0,
          audioStatus: "missing",
          audioUploadedAt: null,
          durationSeconds: 0,
          revision: sql`${sermons.revision} + 1`,
          updatedAt: new Date()
        })
        .where(eq(sermons.id, id))
        .returning();
      if (row && options.audioCleanup) {
        await scheduleSermonAudioCleanup(transaction, {
          sermonId: id,
          ...options.audioCleanup
        });
      }
      return row
        ? audited(transaction, audit, await this.loadChildren(row, transaction))
        : null;
    });
  }

  async getAudioRecord(id: string): Promise<SermonAudioRecord | null> {
    const [row] = await this.db
      .select()
      .from(sermons)
      .where(eq(sermons.id, id))
      .limit(1);
    if (!row?.audioStoragePath || row.audioStatus !== "ready") {
      return null;
    }
    return {
      storagePath: row.audioStoragePath,
      url: row.audioUrl ?? "",
      fileName: row.audioFileName ?? "sermon-audio",
      mimeType: row.audioMimeType ?? "application/octet-stream",
      sizeBytes: row.audioSizeBytes,
      uploadedAt: row.audioUploadedAt ?? new Date(),
      status: row.audioStatus
    };
  }

  async delete(
    id: string,
    options: SermonUpdateOptions,
    audit: AuditLogBuilder<Sermon>
  ): Promise<boolean> {
    const deleted = await this.withLockedSermon(
      id,
      options,
      async (transaction, existing) => {
        // The sermon as it is deleted, under the lock, for its audit row.
        const sermon = await this.loadChildren(existing, transaction);
        if (options.audioCleanup) {
          await scheduleSermonAudioCleanup(transaction, {
            sermonId: id,
            ...options.audioCleanup
          });
        }
        const rows = await transaction
          .delete(sermons)
          .where(eq(sermons.id, id))
          .returning({ id: sermons.id });
        if (rows.length === 0) {
          return false;
        }
        await audited(transaction, audit, sermon);
        return true;
      }
    );
    return deleted ?? false;
  }

  private async withLockedSermon<T>(
    id: string,
    options: SermonUpdateOptions,
    action: (
      transaction: AppTransaction,
      existing: SermonRow
    ) => Promise<T>
  ): Promise<T | null> {
    return this.db.transaction(async (transaction) => {
      const [existing] = await transaction
        .select()
        .from(sermons)
        .where(eq(sermons.id, id))
        .for("update");
      if (!existing) {
        return null;
      }
      if (
        options.expectedRevision !== undefined &&
        existing.revision !== options.expectedRevision
      ) {
        return null;
      }
      return action(transaction, existing);
    });
  }

  private loadChildren(
    row: SermonRow,
    database: SermonReadDatabase = this.db
  ): Promise<Sermon> {
    return loadSermonAggregate(database, row);
  }

}

function sermonSummaryFromRow(row: SermonRow): SermonSummary {
  return {
    id: row.id,
    title: row.title,
    speaker: row.speaker,
    status: row.status,
    sourceLocale: row.sourceLocale as SermonSummary["sourceLocale"],
    updatedAt: row.updatedAt.toISOString()
  };
}

type SermonRow = typeof sermons.$inferSelect;
type AppTransaction = Parameters<Parameters<AppDb["transaction"]>[0]>[0];

// Queues the notification the change announces and records its audit row,
// both in its transaction, and returns the result.
async function audited(
  transaction: AppTransaction,
  audit: AuditLogBuilder<Sermon>,
  sermon: Sermon,
  notify?: NotificationIntentBuilder<Sermon>
) {
  const intent = notify?.(sermon);
  if (intent) {
    await postgresNotificationOutbox(transaction).queue(intent);
  }
  await new PostgresAuditRepository(transaction).record(audit(sermon));
  return sermon;
}
type SermonReadDatabase = Pick<AppDb, "select">;

function dateFromInput(value: string | undefined, fallback: string | Date): Date {
  if (!value) {
    return fallback instanceof Date ? fallback : new Date(fallback);
  }
  return new Date(value);
}

function nextPublishedAt(
  existingPublishedAt: string | Date | null,
  status: Sermon["status"]
): Date | null {
  if (status === "published" && existingPublishedAt === null) {
    return new Date();
  }
  if (status !== "published") {
    return null;
  }
  if (!existingPublishedAt) {
    return new Date();
  }
  return existingPublishedAt instanceof Date
    ? existingPublishedAt
    : new Date(existingPublishedAt);
}
