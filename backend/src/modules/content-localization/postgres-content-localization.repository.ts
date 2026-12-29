import type {
  ContentLocale,
  LocalizedContent,
  LocalizedResourceType
} from "@mbc/api-contracts";
import { and, eq } from "drizzle-orm";

import type { AppDbOrTransaction } from "../../shared/db/client.js";
import {
  eventRecapTranslations,
  lifePostTranslations,
  sermonTranslations
} from "../../shared/db/schema/content_localization.js";
import { eventRecaps } from "../../shared/db/schema/event_recaps.js";
import { publicPosts } from "../../shared/db/schema/life.js";
import { sermons } from "../../shared/db/schema/sermons.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import { adminTranslationChanged } from "./admin_translation_changed.js";
import type { ContentLocalizationRepository, ContentLocalizationSaveResult, ContentLocalizationWriteInput, ReplaceableTranslation } from "./content-localization.repository.js";

type TranslationRow = {
  locale: string;
  sourceVersion: number;
  source: "admin" | "ai";
  fields: unknown;
  provider: string | null;
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  generatedAt: Date | null;
  updatedAt: Date;
};

export class PostgresContentLocalizationRepository
  implements ContentLocalizationRepository
{
  // A transaction reads as the caller's change does (the notification outbox).
  constructor(private readonly db: AppDbOrTransaction) {}

  async list(resourceType: LocalizedResourceType, resourceId: string) {
    const rows = await this.rowsFor(resourceType, resourceId);
    return rows.map(localizedContentFromRow);
  }

  private async upsert(
    resourceType: LocalizedResourceType,
    resourceId: string,
    input: ContentLocalizationWriteInput
  ) {
    const values = {
      locale: input.locale,
      sourceVersion: input.sourceVersion,
      source: input.source,
      fields: input.fields,
      provider: input.provider,
      model: input.model,
      inputTokens: input.inputTokens ?? null,
      outputTokens: input.outputTokens ?? null,
      generatedAt: input.generatedAt ? new Date(input.generatedAt) : null,
      updatedAt: new Date()
    };
    const row = await this.upsertFor(resourceType, resourceId, values);
    return localizedContentFromRow(row);
  }

  saveForSource(
    resourceType: LocalizedResourceType,
    resourceId: string,
    input: ContentLocalizationWriteInput,
    audit: AuditLogBuilder<LocalizedContent>,
    replaceable?: ReplaceableTranslation
  ): Promise<ContentLocalizationSaveResult> {
    return this.db.transaction(async (tx) => {
      // The source stays at this revision until the translation commits, and
      // the next save of one of its translations waits for this one.
      const table = sourceTables[resourceType];
      const [source] = await tx
        .select({ version: sourceVersions[resourceType] })
        .from(table)
        .where(eq(table.id, resourceId))
        .for("no key update");
      if (!source) {
        return { outcome: "source_missing" as const };
      }
      if (source.version !== input.sourceVersion) {
        return { outcome: "source_changed" as const };
      }
      const translations = new PostgresContentLocalizationRepository(tx);
      if (
        replaceable &&
        adminTranslationChanged(
          await translations.list(resourceType, resourceId),
          input.locale,
          replaceable
        )
      ) {
        return { outcome: "admin_translation_changed" as const };
      }
      const localized = await translations.upsert(resourceType, resourceId, input);
      await new PostgresAuditRepository(tx).record(audit(localized));
      return { outcome: "saved" as const, localized };
    });
  }

  async remove(
    resourceType: LocalizedResourceType,
    resourceId: string,
    locale: ContentLocale
  ) {
    if (resourceType === "life_post") {
      await this.db.delete(lifePostTranslations).where(and(eq(lifePostTranslations.lifePostId, resourceId), eq(lifePostTranslations.locale, locale)));
      return;
    }
    if (resourceType === "event_recap") {
      await this.db.delete(eventRecapTranslations).where(and(eq(eventRecapTranslations.eventRecapId, resourceId), eq(eventRecapTranslations.locale, locale)));
      return;
    }
    await this.db.delete(sermonTranslations).where(and(eq(sermonTranslations.sermonId, resourceId), eq(sermonTranslations.locale, locale)));
  }

  private async rowsFor(resourceType: LocalizedResourceType, resourceId: string): Promise<TranslationRow[]> {
    if (resourceType === "life_post") return this.db.select().from(lifePostTranslations).where(eq(lifePostTranslations.lifePostId, resourceId));
    if (resourceType === "event_recap") return this.db.select().from(eventRecapTranslations).where(eq(eventRecapTranslations.eventRecapId, resourceId));
    return this.db.select().from(sermonTranslations).where(eq(sermonTranslations.sermonId, resourceId));
  }

  private async upsertFor(
    resourceType: LocalizedResourceType,
    resourceId: string,
    values: Omit<TranslationRow, "updatedAt"> & { updatedAt: Date }
  ): Promise<TranslationRow> {
    if (resourceType === "life_post") {
      const [row] = await this.db.insert(lifePostTranslations).values({ ...values, lifePostId: resourceId }).onConflictDoUpdate({ target: [lifePostTranslations.lifePostId, lifePostTranslations.locale], set: values }).returning();
      return row!;
    }
    if (resourceType === "event_recap") {
      const [row] = await this.db.insert(eventRecapTranslations).values({ ...values, eventRecapId: resourceId }).onConflictDoUpdate({ target: [eventRecapTranslations.eventRecapId, eventRecapTranslations.locale], set: values }).returning();
      return row!;
    }
    const [row] = await this.db.insert(sermonTranslations).values({ ...values, sermonId: resourceId }).onConflictDoUpdate({ target: [sermonTranslations.sermonId, sermonTranslations.locale], set: values }).returning();
    return row!;
  }
}

const sourceTables = {
  life_post: publicPosts,
  event_recap: eventRecaps,
  sermon: sermons
} satisfies Record<LocalizedResourceType, unknown>;

const sourceVersions = {
  life_post: publicPosts.revision,
  event_recap: eventRecaps.textVersion,
  sermon: sermons.revision
} satisfies Record<LocalizedResourceType, unknown>;

function localizedContentFromRow(row: TranslationRow): LocalizedContent {
  return {
    locale: row.locale as ContentLocale,
    sourceVersion: row.sourceVersion,
    source: row.source as "admin" | "ai",
    fields: row.fields as Record<string, string>,
    provider: row.provider,
    model: row.model,
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    generatedAt: row.generatedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString()
  };
}
