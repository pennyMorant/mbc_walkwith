import type { ContentLocale, ContentLocalizationUpsert, LocalizedContent, LocalizedResourceType } from "@mbc/api-contracts";
import type { AuditLogBuilder, AuditLogWriter } from "../audit/audit.repository.js";
import { rememberEntries, withDeferredAudit } from "../audit/deferred_audit_writer.js";
import { adminTranslationChanged } from "./admin_translation_changed.js";
import type { ContentLocalizationRepository, ContentLocalizationSaveResult, ContentLocalizationWriteInput, ReplaceableTranslation } from "./content-localization.repository.js";

export class InMemoryContentLocalizationRepository implements ContentLocalizationRepository {
  private readonly values = new Map<string, LocalizedContent>();

  constructor(private readonly audit: AuditLogWriter) {}

  async list(resourceType: LocalizedResourceType, resourceId: string) {
    return [...this.values.entries()].filter(([key]) => key.startsWith(`${resourceType}:${resourceId}:`)).map(([, value]) => value);
  }
  private async upsert(resourceType: LocalizedResourceType, resourceId: string, input: ContentLocalizationWriteInput) {
    const value: LocalizedContent = { ...input, inputTokens: input.inputTokens ?? null, outputTokens: input.outputTokens ?? null, generatedAt: input.generatedAt ?? null, updatedAt: new Date().toISOString() };
    this.values.set(key(resourceType, resourceId, input.locale), value);
    return value;
  }
  // The source lives in its own in-memory repository, which the service read
  // just before; only Postgres can check it again in the write.
  saveForSource(
    resourceType: LocalizedResourceType,
    resourceId: string,
    input: ContentLocalizationWriteInput,
    audit: AuditLogBuilder<LocalizedContent>,
    replaceable?: ReplaceableTranslation
  ): Promise<ContentLocalizationSaveResult> {
    const saved = key(resourceType, resourceId, input.locale);
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        if (
          replaceable &&
          adminTranslationChanged(
            await this.list(resourceType, resourceId),
            input.locale,
            replaceable
          )
        ) {
          return { outcome: "admin_translation_changed" as const };
        }
        const localized = await this.upsert(resourceType, resourceId, input);
        await writer.record(audit(localized));
        return { outcome: "saved" as const, localized };
      },
      rememberEntries(this.values, (_, entry) => entry === saved)
    );
  }
  async remove(resourceType: LocalizedResourceType, resourceId: string, locale: ContentLocale) {
    this.values.delete(key(resourceType, resourceId, locale));
  }
}
function key(type: string, id: string, locale: string) { return `${type}:${id}:${locale}`; }
