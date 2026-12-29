import type { MediaCleanupListQuery } from "@mbc/api-contracts";
import { and, desc, eq, isNull, lte, or, sql } from "drizzle-orm";

import type { AppDb, AppDbOrTransaction } from "../../shared/db/client.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import { churchDirectoryPhotos } from "../../shared/db/schema/church_directory.js";
import {
  mediaAssets,
  mediaObjectCleanupTasks
} from "../../shared/db/schema/media.js";
import {
  cleanupClaimEnd,
  firstCleanupAttemptAt,
  type CleanupAttemptResult
} from "../../shared/object_cleanup/object_cleanup_task.js";
import { claimPostgresCleanupTask } from "../../shared/object_cleanup/postgres_cleanup_claim.js";
import {
  decodeListCursor,
  listPageFromRows,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import type {
  MediaCleanupClaimTarget,
  MediaCleanupRepository,
  MediaCleanupTaskRecord,
  ScheduleMediaCleanupInput
} from "./media_cleanup.repository.js";

export class PostgresMediaCleanupRepository implements MediaCleanupRepository {
  constructor(private readonly db: AppDb) {}

  schedule(
    input: ScheduleMediaCleanupInput,
    now: Date
  ): Promise<MediaCleanupTaskRecord | null> {
    return schedulePostgresMediaCleanup(this.db, input, now);
  }

  async restart(input: ScheduleMediaCleanupInput, now: Date): Promise<void> {
    const fresh = freshTask(input, now);
    await this.db
      .insert(mediaObjectCleanupTasks)
      .values({ storageKey: input.storageKey, ...fresh })
      .onConflictDoUpdate({
        target: mediaObjectCleanupTasks.storageKey,
        set: fresh
      });
  }

  async list(
    query: MediaCleanupListQuery
  ): Promise<ListPage<MediaCleanupTaskRecord>> {
    const rows = await this.db
      .select()
      .from(mediaObjectCleanupTasks)
      .where(
        and(
          query.status
            ? eq(mediaObjectCleanupTasks.status, query.status)
            : undefined,
          afterListCursor(
            mediaObjectCleanupTasks.updatedAt,
            mediaObjectCleanupTasks.id,
            query.cursor ? decodeListCursor(query.cursor) : null
          )
        )
      )
      .orderBy(
        desc(mediaObjectCleanupTasks.updatedAt),
        desc(mediaObjectCleanupTasks.id)
      )
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.updatedAt, id: row.id }),
      toRecord
    );
  }

  async getById(id: string): Promise<MediaCleanupTaskRecord | null> {
    const [row] = await this.db
      .select()
      .from(mediaObjectCleanupTasks)
      .where(eq(mediaObjectCleanupTasks.id, id))
      .limit(1);
    return row ? toRecord(row) : null;
  }

  async claim(
    target: MediaCleanupClaimTarget,
    now: Date
  ): Promise<MediaCleanupTaskRecord | null> {
    const id = await claimPostgresCleanupTask(this.db, {
      table: mediaObjectCleanupTasks,
      objectKey: mediaObjectCleanupTasks.storageKey,
      boundKeys: [
        mediaAssets.storageKey,
        mediaAssets.previewStorageKey,
        churchDirectoryPhotos.storageKey
      ],
      target,
      now,
      claimedUntil: cleanupClaimEnd(now)
    });
    return id === null ? null : this.getById(id);
  }

  async completeAttempt(
    claimed: MediaCleanupTaskRecord,
    result: CleanupAttemptResult,
    audit?: AuditLogBuilder<MediaCleanupTaskRecord>
  ): Promise<MediaCleanupTaskRecord | null> {
    return this.db.transaction(async (transaction) => {
      const now = new Date();
      const [row] = await transaction
        .update(mediaObjectCleanupTasks)
        .set({
          status: result.succeeded ? "succeeded" : "failed",
          attempts: sql`${mediaObjectCleanupTasks.attempts} + 1`,
          lastError: result.error,
          completedAt: result.succeeded ? now : null,
          nextAttemptAt: result.nextAttemptAt,
          claimedUntil: null,
          updatedAt: now
        })
        .where(holdsClaim(claimed))
        .returning();
      if (!row) {
        return null;
      }
      const completed = toRecord(row);
      if (audit) {
        await new PostgresAuditRepository(transaction).record(audit(completed));
      }
      return completed;
    });
  }

  async expireClaim(claimed: MediaCleanupTaskRecord, now: Date): Promise<void> {
    await this.db
      .update(mediaObjectCleanupTasks)
      .set({ claimedUntil: now })
      .where(holdsClaim(claimed));
  }
}

function holdsClaim(claimed: MediaCleanupTaskRecord) {
  return and(
    eq(mediaObjectCleanupTasks.id, claimed.id),
    eq(mediaObjectCleanupTasks.claimedUntil, new Date(claimed.claimedUntil!))
  );
}

/** Null when an attempt is deleting the object right now. */
export async function schedulePostgresMediaCleanup(
  db: AppDbOrTransaction,
  input: ScheduleMediaCleanupInput,
  now: Date
): Promise<MediaCleanupTaskRecord | null> {
  const fresh = freshTask(input, now);
  const [row] = await db
    .insert(mediaObjectCleanupTasks)
    .values({ storageKey: input.storageKey, ...fresh })
    .onConflictDoUpdate({
      target: mediaObjectCleanupTasks.storageKey,
      set: fresh,
      setWhere: or(
        isNull(mediaObjectCleanupTasks.claimedUntil),
        lte(mediaObjectCleanupTasks.claimedUntil, now)
      )!
    })
    .returning();
  return row ? toRecord(row) : null;
}

function freshTask(input: ScheduleMediaCleanupInput, now: Date) {
  return {
    mediaAssetId: input.mediaAssetId,
    reason: input.reason,
    status: "pending" as const,
    attempts: 0,
    lastError: null,
    completedAt: null,
    nextAttemptAt: firstCleanupAttemptAt(input.reason, now),
    claimedUntil: null,
    createdAt: now,
    updatedAt: now
  };
}

type CleanupRow = typeof mediaObjectCleanupTasks.$inferSelect;

function toRecord(row: CleanupRow): MediaCleanupTaskRecord {
  return {
    id: row.id,
    mediaAssetId: row.mediaAssetId,
    storageKey: row.storageKey,
    reason: row.reason,
    status: row.status,
    attempts: row.attempts,
    lastError: row.lastError,
    completedAt: row.completedAt?.toISOString() ?? null,
    nextAttemptAt: row.nextAttemptAt.toISOString(),
    claimedUntil: row.claimedUntil?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}
