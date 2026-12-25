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
  | { outcome: "source_changed" };

export interface ContentLocalizationRepository {
  list(resourceType: LocalizedResourceType, resourceId: string): Promise<LocalizedContent[]>;
  upsert(
    resourceType: LocalizedResourceType,
    resourceId: string,
    input: ContentLocalizationWriteInput
  ): Promise<LocalizedContent>;
  /**
   * Writes a translation of the source revision it names, and its audit row,
   * in one transaction. A source that is gone or has another revision by then
   * writes neither.
   */
  saveForSource(
    resourceType: LocalizedResourceType,
    resourceId: string,
    input: ContentLocalizationWriteInput,
    audit: AuditLogBuilder<LocalizedContent>
  ): Promise<ContentLocalizationSaveResult>;
  remove(resourceType: LocalizedResourceType, resourceId: string, locale: ContentLocale): Promise<void>;
}

export type ContentLocalizationWriteInput = ContentLocalizationUpsert & {
  inputTokens?: number | null;
  outputTokens?: number | null;
  generatedAt?: string | null;
};
