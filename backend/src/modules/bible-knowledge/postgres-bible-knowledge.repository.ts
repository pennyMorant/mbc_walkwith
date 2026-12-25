import type {
  BibleKnowledgeEntity,
  BibleKnowledgeSection,
  BibleKnowledgeListQuery,
  BibleKnowledgeUpdateRequest,
  BibleKnowledgeUpsertRequest
} from "@mbc/api-contracts";
import { and, eq, or, sql } from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import type { AppDb } from "../../shared/db/client.js";
import {
  afterTextListCursor,
  textListOrder
} from "../../shared/db/list_cursor_filter.js";
import {
  bibleKnowledgeEntities
} from "../../shared/db/schema/bible_knowledge.js";
import type { ListPage } from "../../shared/pagination/list_cursor.js";
import {
  decodeTextListCursor,
  textListPageFromRows
} from "../../shared/pagination/text_list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import type {
  BibleKnowledgeKey,
  BibleKnowledgeRepository,
  BibleKnowledgeUpdateAttempt
} from "./bible-knowledge.repository.js";

export class PostgresBibleKnowledgeRepository
  implements BibleKnowledgeRepository
{
  constructor(private readonly db: AppDb) {}

  async list(
    query: BibleKnowledgeListQuery
  ): Promise<ListPage<BibleKnowledgeEntity>> {
    const filters = [
      eq(bibleKnowledgeEntities.locale, query.locale),
      eq(bibleKnowledgeEntities.translationId, query.translationId),
      query.type ? eq(bibleKnowledgeEntities.type, query.type) : undefined,
      query.status ? eq(bibleKnowledgeEntities.status, query.status) : undefined,
      query.query
        ? or(
            containsText(bibleKnowledgeEntities.id, query.query),
            containsText(bibleKnowledgeEntities.type, query.query),
            containsText(bibleKnowledgeEntities.name, query.query),
            containsText(bibleKnowledgeEntities.category, query.query),
            containsText(bibleKnowledgeEntities.summary, query.query),
            containsText(bibleKnowledgeEntities.description, query.query),
            sql`exists (
              select 1
              from jsonb_array_elements_text(${bibleKnowledgeEntities.aliases}) as alias
              where ${containsText(sql`alias`, query.query)}
            )`
          )
        : undefined,
      afterTextListCursor(
        bibleKnowledgeEntities.name,
        bibleKnowledgeEntities.id,
        query.cursor ? decodeTextListCursor(query.cursor) : null
      )
    ].filter((filter) => filter !== undefined);

    const rows = await this.db
      .select()
      .from(bibleKnowledgeEntities)
      .where(and(...filters))
      .orderBy(
        ...textListOrder(bibleKnowledgeEntities.name, bibleKnowledgeEntities.id)
      )
      .limit(query.limit + 1);
    return textListPageFromRows(
      rows,
      query.limit,
      (row) => ({ text: row.name, id: row.id }),
      entityFromRow
    );
  }

  async getByKey(key: BibleKnowledgeKey): Promise<BibleKnowledgeEntity | null> {
    const [row] = await this.db
      .select()
      .from(bibleKnowledgeEntities)
      .where(keyFilter(key))
      .limit(1);
    return row ? entityFromRow(row) : null;
  }

  async create(
    input: BibleKnowledgeUpsertRequest,
    audit: AuditLogBuilder<BibleKnowledgeEntity> | null
  ): Promise<BibleKnowledgeEntity | null> {
    return this.db.transaction(async (transaction) => {
      const [row] = await transaction
        .insert(bibleKnowledgeEntities)
        .values({
          id: input.id,
          type: input.type,
          locale: input.locale,
          translationId: input.translationId,
          name: input.name,
          category: input.category,
          summary: input.summary,
          description: input.description,
          sections: input.sections,
          aliases: input.aliases,
          verseAliases: input.verseAliases,
          status: input.status,
          updatedAt: new Date()
        })
        .onConflictDoNothing()
        .returning();
      if (!row) {
        return null;
      }
      const entity = entityFromRow(row);
      if (audit) {
        await new PostgresAuditRepository(transaction).record(audit(entity));
      }
      return entity;
    });
  }

  async update(
    key: BibleKnowledgeKey,
    input: BibleKnowledgeUpdateRequest,
    audit: AuditLogBuilder<BibleKnowledgeUpdateAttempt> | null
  ): Promise<BibleKnowledgeEntity | null> {
    return this.db.transaction(async (transaction) => {
      // Locked: the update writes back every field it was not given, and an
      // edit made at the same time must not be undone by it.
      const [existing] = await transaction
        .select()
        .from(bibleKnowledgeEntities)
        .where(keyFilter(key))
        .for("update");
      if (!existing) {
        return null;
      }
      const before = entityFromRow(existing);
      const [row] = await transaction
        .update(bibleKnowledgeEntities)
        .set({
          type: input.type ?? before.type,
          name: input.name ?? before.name,
          category: input.category ?? before.category,
          summary: input.summary ?? before.summary,
          description: input.description ?? before.description,
          sections: input.sections ?? before.sections,
          aliases: input.aliases ?? before.aliases,
          verseAliases: input.verseAliases ?? before.verseAliases,
          status: input.status ?? before.status,
          updatedAt: new Date()
        })
        .where(keyFilter(key))
        .returning();
      if (!row) {
        throw new Error("Bible knowledge update returned no row.");
      }
      const after = entityFromRow(row);
      if (audit) {
        await new PostgresAuditRepository(transaction).record(
          audit({ before, after })
        );
      }
      return after;
    });
  }

  async delete(
    key: BibleKnowledgeKey,
    audit: AuditLogBuilder<BibleKnowledgeEntity>
  ): Promise<boolean> {
    return this.db.transaction(async (transaction) => {
      const [deleted] = await transaction
        .delete(bibleKnowledgeEntities)
        .where(keyFilter(key))
        .returning();
      if (!deleted) {
        return false;
      }
      await new PostgresAuditRepository(transaction).record(
        audit(entityFromRow(deleted))
      );
      return true;
    });
  }
}

type BibleKnowledgeRow = typeof bibleKnowledgeEntities.$inferSelect;

function entityFromRow(row: BibleKnowledgeRow): BibleKnowledgeEntity {
  return {
    id: row.id,
    type: row.type as BibleKnowledgeEntity["type"],
    locale: row.locale,
    translationId: row.translationId as BibleKnowledgeEntity["translationId"],
    name: row.name,
    category: row.category,
    summary: row.summary,
    description: row.description,
    sections: sectionsFromJson(row.sections),
    aliases: stringArrayFromJson(row.aliases),
    verseAliases: verseAliasesFromJson(row.verseAliases),
    status: row.status as BibleKnowledgeEntity["status"]
  };
}

function sectionsFromJson(value: unknown): BibleKnowledgeSection[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((item): item is Record<string, unknown> => {
      return Boolean(item) && typeof item === "object" && !Array.isArray(item);
    })
    .map((item) => ({
      type: typeof item.type === "string" ? item.type : "overview",
      title: typeof item.title === "string" ? item.title : "Overview",
      body: typeof item.body === "string" ? item.body : ""
    }))
    .filter((section) => section.title.trim() && section.body.trim());
}

function keyFilter(key: BibleKnowledgeKey) {
  return and(
    eq(bibleKnowledgeEntities.id, key.id),
    eq(bibleKnowledgeEntities.locale, key.locale),
    eq(bibleKnowledgeEntities.translationId, key.translationId)
  );
}

function stringArrayFromJson(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function verseAliasesFromJson(value: unknown): Record<string, string[]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return Object.fromEntries(
    Object.entries(value).map(([verseId, aliases]) => [
      verseId,
      stringArrayFromJson(aliases)
    ])
  );
}
