import type { WorshipSchedule } from "@mbc/api-contracts";
import { and, desc, eq, gte, inArray, isNotNull, lte } from "drizzle-orm";

import type { AppDb } from "../../shared/db/client.js";
import {
  worshipSchedule,
  worshipServices
} from "../../shared/db/schema/worship.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import type {
  WorshipAudit,
  WorshipRepository,
  WorshipScheduleContent,
  WorshipServiceRecord
} from "./worship.repository.js";

export class PostgresWorshipRepository implements WorshipRepository {
  constructor(private readonly db: AppDb) {}

  async getSchedule() {
    const [row] = await this.db.select().from(worshipSchedule);
    return row ? scheduleFromRow(row) : null;
  }

  saveSchedule(
    content: WorshipScheduleContent,
    expectedRevision: number,
    clearFrom: string | null,
    audit: WorshipAudit<WorshipSchedule>
  ): Promise<WorshipSchedule | null> {
    return this.db.transaction(async (transaction) => {
      const [before] = await transaction
        .select()
        .from(worshipSchedule)
        .for("update");
      if ((before?.revision ?? 0) !== expectedRevision) return null;
      const values = {
        ...content,
        revision: expectedRevision + 1,
        updatedAt: new Date()
      };
      // Two first saves at once: the second finds the row and changes nothing.
      const [row] = before
        ? await transaction.update(worshipSchedule).set(values).returning()
        : await transaction
            .insert(worshipSchedule)
            .values(values)
            .onConflictDoNothing()
            .returning();
      if (!row) return null;
      if (clearFrom) {
        await transaction
          .delete(worshipServices)
          .where(gte(worshipServices.date, clearFrom));
      }
      const after = scheduleFromRow(row);
      await new PostgresAuditRepository(transaction).record(
        audit(before ? scheduleFromRow(before) : null, after)
      );
      return after;
    });
  }

  async findServices(dates: string[]) {
    if (dates.length === 0) return [];
    const rows = await this.db
      .select()
      .from(worshipServices)
      .where(inArray(worshipServices.date, dates));
    return rows.map(serviceFromRow);
  }

  async listWatchable(upTo: string, limit: number) {
    const rows = await this.db
      .select()
      .from(worshipServices)
      .where(
        and(
          lte(worshipServices.date, upTo),
          isNotNull(worshipServices.youtubeVideoId)
        )
      )
      .orderBy(desc(worshipServices.date))
      .limit(limit);
    return rows.map(serviceFromRow);
  }

  async findByVideo(youtubeVideoId: string) {
    const [row] = await this.db
      .select()
      .from(worshipServices)
      .where(eq(worshipServices.youtubeVideoId, youtubeVideoId))
      .orderBy(desc(worshipServices.date))
      .limit(1);
    return row ? serviceFromRow(row) : null;
  }

  saveVideo(
    date: string,
    youtubeVideoId: string | null,
    expectedRevision: number,
    audit: WorshipAudit<WorshipServiceRecord>
  ): Promise<WorshipServiceRecord | null> {
    return this.db.transaction(async (transaction) => {
      const [before] = await transaction
        .select()
        .from(worshipServices)
        .where(eq(worshipServices.date, date))
        .for("update");
      if ((before?.revision ?? 0) !== expectedRevision) return null;
      const values = {
        youtubeVideoId,
        revision: expectedRevision + 1,
        updatedAt: new Date()
      };
      const [row] = before
        ? await transaction
            .update(worshipServices)
            .set(values)
            .where(eq(worshipServices.date, date))
            .returning()
        : await transaction
            .insert(worshipServices)
            .values({ date, ...values })
            .onConflictDoNothing()
            .returning();
      if (!row) return null;
      const after = serviceFromRow(row);
      await new PostgresAuditRepository(transaction).record(
        audit(before ? serviceFromRow(before) : null, after)
      );
      return after;
    });
  }
}

function scheduleFromRow(
  row: typeof worshipSchedule.$inferSelect
): WorshipSchedule {
  const { id: _id, updatedAt, ...schedule } = row;
  return { ...schedule, updatedAt: updatedAt.toISOString() };
}

function serviceFromRow(
  row: typeof worshipServices.$inferSelect
): WorshipServiceRecord {
  const { updatedAt: _updatedAt, ...service } = row;
  return service;
}
