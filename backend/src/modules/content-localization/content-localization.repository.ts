import type {
  ContentLocale,
  ContentLocalizationUpsert,
  LocalizedContent,
  LocalizedResourceType
} from "@mbc/api-contracts";

import type { AuditLogBuilder } from "../audit/audit.repository.js";

export type ContentLocalizationSaveResult =
  | { outcome: "saved"; localized: LocalizedContent }
  | { outcome: "source_missing" }
  | { outcome: "source_changed" }
  | { outcome: "admin_translation_changed" };

/** What a save requires of the translation it replaces. */
export type ReplaceableTranslation = {
  // An admin's translation saved at any other time than this stays.
  adminTranslationSavedAt: string | null;
};

export interface ContentLocalizationRepository {
  list(resourceType: LocalizedResourceType, resourceId: string): Promise<LocalizedContent[]>;
  /**
   * Writes a translation of the source revision it names, and its audit row,
   * in one transaction. A source that is gone or has another revision by then
   * writes neither. Saves for one source run one after another.
   */
  saveForSource(
    resourceType: LocalizedResourceType,
    resourceId: string,
    input: ContentLocalizationWriteInput,
    audit: AuditLogBuilder<LocalizedContent>,
    replaceable?: ReplaceableTranslation
  ): Promise<ContentLocalizationSaveResult>;
  remove(resourceType: LocalizedResourceType, resourceId: string, locale: ContentLocale): Promise<void>;
}

export type ContentLocalizationWriteInput = ContentLocalizationUpsert & {
  inputTokens?: number | null;
  outputTokens?: number | null;
  generatedAt?: string | null;
};
