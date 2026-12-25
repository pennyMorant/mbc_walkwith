import type {
  SermonAudioCleanupListQuery,
  SermonAudioCleanupTask
} from "@mbc/api-contracts";
import { and, desc, eq, isNull, lte, or, sql } from "drizzle-orm";

import type { AppDb } from "../../shared/db/client.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import { sermonAudioCleanupTasks, sermons } from "../../shared/db/schema/sermons.js";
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
import {
  toPublicSermonAudioCleanupTask,
  type ScheduleSermonAudioCleanupInput,
  type SermonAudioCleanupClaimTarget,
  type SermonAudioCleanupRepository,
  type SermonAudioCleanupTaskRecord
} from "./sermon_audio_cleanup.repository.js";

export class PostgresSermonAudioCleanupRepository
  implements SermonAudioCleanupRepository
{
  constructor(private readonly db: AppDb) {}

  async schedule(
    input: ScheduleSermonAudioCleanupInput,
    now: Date
  ): Promise<SermonAudioCleanupTaskRecord | null> {
    const fresh = freshTask(input, now);
    const [row] = await this.db
      .insert(sermonAudioCleanupTasks)
      .values({ storagePath: input.storagePath, ...fresh })
      .onConflictDoUpdate({
        target: sermonAudioCleanupTasks.storagePath,
        set: fresh,
        setWhere: or(
          isNull(sermonAudioCleanupTasks.claimedUntil),
          lte(sermonAudioCleanupTasks.claimedUntil, now)
        )!
      })
      .returning();
    return row ? toRecord(row) : null;
  }

  async restart(
    input: ScheduleSermonAudioCleanupInput,
    now: Date
  ): Promise<void> {
    const fresh = freshTask(input, now);
    await this.db
      .insert(sermonAudioCleanupTasks)
      .values({ storagePath: input.storagePath, ...fresh })
      .onConflictDoUpdate({
        target: sermonAudioCleanupTasks.storagePath,
        set: fresh
      });
  }

  async list(
    query: SermonAudioCleanupListQuery
  ): Promise<ListPage<SermonAudioCleanupTask>> {
    const rows = await this.db
      .select()
      .from(sermonAudioCleanupTasks)
      .where(
        and(
          query.status
            ? eq(sermonAudioCleanupTasks.status, query.status)
            : undefined,
          afterListCursor(
            sermonAudioCleanupTasks.updatedAt,
            sermonAudioCleanupTasks.id,
            query.cursor ? decodeListCursor(query.cursor) : null
          )
        )
      )
      .orderBy(
        desc(sermonAudioCleanupTasks.updatedAt),
        desc(sermonAudioCleanupTasks.id)
      )
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      (row) => ({ at: row.updatedAt, id: row.id }),
      (row) => toPublicSermonAudioCleanupTask(toRecord(row))
    );
  }

  async getById(id: string): Promise<SermonAudioCleanupTaskRecord | null> {
    const [row] = await this.db
      .select()
      .from(sermonAudioCleanupTasks)
      .where(eq(sermonAudioCleanupTasks.id, id))
      .limit(1);
    return row ? toRecord(row) : null;
  }

  async claim(
    target: SermonAudioCleanupClaimTarget,
    now: Date
  ): Promise<SermonAudioCleanupTaskRecord | null> {
    const id = await claimPostgresCleanupTask(this.db, {
      table: sermonAudioCleanupTasks,
      objectKey: sermonAudioCleanupTasks.storagePath,
      boundTable: sermons,
      boundKey: sermons.audioStoragePath,
      target,
      now,
      claimedUntil: cleanupClaimEnd(now)
    });
    return id === null ? null : this.getById(id);
  }

  async completeAttempt(
    claimed: SermonAudioCleanupTaskRecord,
    result: CleanupAttemptResult,
    audit?: AuditLogBuilder<SermonAudioCleanupTaskRecord>
  ): Promise<SermonAudioCleanupTaskRecord | null> {
    return this.db.transaction(async (transaction) => {
      const now = new Date();
      const [row] = await transaction
        .update(sermonAudioCleanupTasks)
        .set({
          status: result.succeeded ? "succeeded" : "failed",
          attempts: sql`${sermonAudioCleanupTasks.attempts} + 1`,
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

  async expireClaim(claimed: SermonAudioCleanupTaskRecord, now: Date): Promise<void> {
    await this.db
      .update(sermonAudioCleanupTasks)
      .set({ claimedUntil: now })
      .where(holdsClaim(claimed));
  }
}

function holdsClaim(claimed: SermonAudioCleanupTaskRecord) {
  return and(
    eq(sermonAudioCleanupTasks.id, claimed.id),
    eq(sermonAudioCleanupTasks.claimedUntil, new Date(claimed.claimedUntil!))
  );
}

function freshTask(input: ScheduleSermonAudioCleanupInput, now: Date) {
  return {
    sermonId: input.sermonId,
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

type CleanupRow = typeof sermonAudioCleanupTasks.$inferSelect;

function toRecord(row: CleanupRow): SermonAudioCleanupTaskRecord {
  return {
    id: row.id,
    sermonId: row.sermonId,
    storagePath: row.storagePath,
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
