import type {
  MediaAsset,
  MediaAssetListQuery,
  MediaAssetUpdateRequest
} from "@mbc/api-contracts";
import { and, desc, eq, inArray } from "drizzle-orm";

import type {
  AppDb,
  AppDbOrTransaction,
  AppTransaction
} from "../../shared/db/client.js";
import { lockClientRequest } from "../../shared/db/client_request_lock.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import {
  mediaAssets,
  mediaObjectCleanupTasks
} from "../../shared/db/schema/media.js";
import type {
  ClientRequest,
  ClientRequestResult,
  EarlierClientRequest
} from "../../shared/idempotency/client_request.js";
import { untouchedCleanupTask } from "../../shared/object_cleanup/postgres_cleanup_claim.js";
import {
  decodeListCursor,
  listPageFromRows,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import { schedulePostgresMediaCleanup } from "./postgres_media_cleanup.repository.js";
import type {
  CreateMediaAssetInput,
  ExpectedMediaPlacement,
  MediaAssetChange,
  MediaRepository,
  RelocateMediaAssetLifecycle,
  UpdateMediaAssetRecordInput
} from "./media.repository.js";

export class PostgresMediaRepository implements MediaRepository {
  constructor(private readonly db: AppDb) {}

  findEarlierUpload(
    clientRequestId: string
  ): Promise<EarlierClientRequest<MediaAsset> | null> {
    return earlierUpload(this.db, clientRequestId);
  }

  async create(
    input: CreateMediaAssetInput,
    clientRequest: ClientRequest,
    cleanupTaskId: string,
    audit: AuditLogBuilder<MediaAsset>
  ): Promise<ClientRequestResult<MediaAsset>> {
    return this.db.transaction(async (transaction) => {
      // Copies of one upload in flight at once wait here, and each later
      // one finds the first's asset once it commits.
      await lockClientRequest(transaction, "media.upload", clientRequest.id);
      const earlier = await earlierUpload(transaction, clientRequest.id);
      if (earlier) {
        return earlier;
      }
      const [row] = await transaction
        .insert(mediaAssets)
        .values({
          ...toInsertValues(input),
          clientRequestId: clientRequest.id,
          clientRequestHash: clientRequest.requestHash
        })
        .returning();
      const [discarded] = await transaction
        .delete(mediaObjectCleanupTasks)
        .where(
          and(
            eq(mediaObjectCleanupTasks.id, cleanupTaskId),
            untouchedCleanupTask(mediaObjectCleanupTasks),
            eq(mediaObjectCleanupTasks.mediaAssetId, input.id),
            eq(mediaObjectCleanupTasks.storageKey, input.storageKey)
          )
        )
        .returning({ id: mediaObjectCleanupTasks.id });
      if (!discarded) {
        throw new Error("Media cleanup candidate was not found during binding.");
      }
      const asset = mediaAssetFromRow(row!);
      await new PostgresAuditRepository(transaction).record(audit(asset));
      return { status: "created" as const, value: asset };
    });
  }

  async getById(id: string): Promise<MediaAsset | null> {
    const [row] = await this.db
      .select()
      .from(mediaAssets)
      .where(eq(mediaAssets.id, id))
      .limit(1);
    return row ? mediaAssetFromRow(row) : null;
  }

  async getStorageKey(id: string): Promise<string | null> {
    const [row] = await this.db
      .select({ storageKey: mediaAssets.storageKey })
      .from(mediaAssets)
      .where(eq(mediaAssets.id, id))
      .limit(1);
    return row?.storageKey ?? null;
  }

  async getByIds(ids: string[]): Promise<MediaAsset[]> {
    if (ids.length === 0) {
      return [];
    }
    const rows = await this.db
      .select()
      .from(mediaAssets)
      .where(inArray(mediaAssets.id, [...new Set(ids)]));
    return rows.map(mediaAssetFromRow);
  }

  async list(query: MediaAssetListQuery): Promise<ListPage<MediaAsset>> {
    const filters = [
      query.kind ? eq(mediaAssets.kind, query.kind) : undefined,
      query.visibility
        ? eq(mediaAssets.visibility, query.visibility)
        : undefined,
      query.consentStatus
        ? eq(mediaAssets.consentStatus, query.consentStatus)
        : undefined,
      afterListCursor(
        mediaAssets.createdAt,
        mediaAssets.id,
        query.cursor ? decodeListCursor(query.cursor) : null
      )
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(mediaAssets)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(mediaAssets.createdAt), desc(mediaAssets.id))
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.createdAt, id: row.id }),
      mediaAssetFromRow
    );
  }

  async update(
    id: string,
    input: UpdateMediaAssetRecordInput,
    expected: ExpectedMediaPlacement | null,
    audit: AuditLogBuilder<MediaAssetChange>
  ): Promise<MediaAsset | null> {
    return this.db.transaction(async (transaction) => {
      const before = await lockAsset(transaction, id);
      if (
        !before ||
        (expected &&
          (before.storageKey !== expected.storageKey ||
            before.consentStatus !== expected.consentStatus))
      ) {
        return null;
      }
      return applyUpdate(transaction, before, input, audit);
    });
  }

  async relocate(
    id: string,
    input: UpdateMediaAssetRecordInput,
    lifecycle: RelocateMediaAssetLifecycle,
    audit: AuditLogBuilder<MediaAssetChange>
  ): Promise<MediaAsset | null> {
    return this.db.transaction(async (transaction) => {
      if (input.storageKey !== lifecycle.targetStorageKey) {
        throw new Error("Media relocation target does not match lifecycle state.");
      }
      const before = await lockAsset(transaction, id);
      if (before?.storageKey !== lifecycle.sourceStorageKey) return null;
      const [discarded] = await transaction
        .delete(mediaObjectCleanupTasks)
        .where(
          and(
            eq(mediaObjectCleanupTasks.id, lifecycle.targetCleanupTaskId),
            untouchedCleanupTask(mediaObjectCleanupTasks),
            eq(mediaObjectCleanupTasks.mediaAssetId, id),
            eq(mediaObjectCleanupTasks.storageKey, lifecycle.targetStorageKey)
          )
        )
        .returning({ id: mediaObjectCleanupTasks.id });
      if (!discarded) {
        throw new Error("Media relocation cleanup candidate was not found.");
      }
      const scheduled = await schedulePostgresMediaCleanup(
        transaction,
        {
          mediaAssetId: id,
          storageKey: lifecycle.sourceStorageKey,
          reason: "relocated_source"
        },
        new Date()
      );
      if (!scheduled) {
        throw new Error("Media relocation source is already being deleted.");
      }
      return applyUpdate(transaction, before, input, audit);
    });
  }
}

async function lockAsset(transaction: AppTransaction, id: string) {
  const [row] = await transaction
    .select()
    .from(mediaAssets)
    .where(eq(mediaAssets.id, id))
    .for("update");
  return row;
}

async function applyUpdate(
  transaction: AppTransaction,
  before: MediaAssetRow,
  { storageKey, url, ...metadata }: UpdateMediaAssetRecordInput,
  audit: AuditLogBuilder<MediaAssetChange>
): Promise<MediaAsset> {
  const [row] = await transaction
    .update(mediaAssets)
    .set({
      ...metadata,
      ...(storageKey === undefined ? {} : { storageKey }),
      ...(url === undefined ? {} : { publicUrl: url ?? "" }),
      updatedAt: new Date()
    })
    .where(eq(mediaAssets.id, before.id))
    .returning();
  const after = mediaAssetFromRow(row!);
  await new PostgresAuditRepository(transaction).record(
    audit({ before: mediaAssetFromRow(before), after })
  );
  return after;
}

async function earlierUpload(
  db: AppDbOrTransaction,
  clientRequestId: string
): Promise<EarlierClientRequest<MediaAsset> | null> {
  const [row] = await db
    .select()
    .from(mediaAssets)
    .where(eq(mediaAssets.clientRequestId, clientRequestId))
    .limit(1);
  return row
    ? {
        status: "earlier",
        value: mediaAssetFromRow(row),
        requestHash: row.clientRequestHash
      }
    : null;
}

function toInsertValues(input: CreateMediaAssetInput) {
  return {
    id: input.id,
    kind: input.kind,
    visibility: input.visibility,
    consentStatus: input.consentStatus,
    storageKey: input.storageKey,
    publicUrl: input.url ?? "",
    originalFileName: input.originalFileName,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    width: input.width,
    height: input.height,
    focalX: input.focalX,
    focalY: input.focalY,
    altText: input.altText,
    caption: input.caption,
    copyrightSource: input.copyrightSource
  };
}

type MediaAssetRow = typeof mediaAssets.$inferSelect;

function mediaAssetFromRow(row: MediaAssetRow): MediaAsset {
  return {
    id: row.id,
    kind: row.kind,
    visibility: row.visibility,
    consentStatus: row.consentStatus,
    url: row.publicUrl || null,
    originalFileName: row.originalFileName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    width: row.width,
    height: row.height,
    focalX: row.focalX,
    focalY: row.focalY,
    altText: row.altText,
    caption: row.caption,
    copyrightSource: row.copyrightSource,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}
