import type { ContentLocale, ContentLocalizationUpsert, LocalizedContent, LocalizedResourceType } from "@mbc/api-contracts";
import { contentLocalizationUpdateAudit } from "./content_localization_audit.js";
import {
  contentLocalizationFieldsInvalid,
  contentLocalizationResourceNotFound,
  contentLocalizationSourceChanged
} from "./content_localization_errors.js";
import type { ContentLocalizationRepository, ContentLocalizationWriteInput } from "./content-localization.repository.js";

export class ContentLocalizationService {
  constructor(private readonly repository: ContentLocalizationRepository) {}
  list(resourceType: LocalizedResourceType, resourceId: string) { return this.repository.list(resourceType, resourceId); }
  upsert(resourceType: LocalizedResourceType, resourceId: string, input: ContentLocalizationWriteInput) { return this.repository.upsert(resourceType, resourceId, input); }
  /**
   * A translation an admin wrote, audited in its transaction. The repository
   * checks the source again there, so an edit that lands in between refuses
   * the translation instead of leaving it on the wrong version.
   */
  async saveByAdmin(
    resourceType: LocalizedResourceType,
    resourceId: string,
    input: ContentLocalizationUpsert,
    directory: ContentLocalizationResourceDirectory,
    actorAdminUserId: string
  ): Promise<LocalizedContent> {
    const source = await directory.get(resourceType, resourceId);
    if (!source) {
      throw contentLocalizationResourceNotFound();
    }
    if (source.version !== input.sourceVersion) {
      throw contentLocalizationSourceChanged();
    }
    if (Object.keys(input.fields).some((field) => !source.allowedFields.includes(field))) {
      throw contentLocalizationFieldsInvalid();
    }
    const result = await this.repository.saveForSource(
      resourceType,
      resourceId,
      input,
      () => contentLocalizationUpdateAudit(actorAdminUserId, resourceType, resourceId, input)
    );
    if (result.outcome === "source_missing") {
      throw contentLocalizationResourceNotFound();
    }
    if (result.outcome === "source_changed") {
      throw contentLocalizationSourceChanged();
    }
    return result.localized;
  }

  async resolve(resourceType: LocalizedResourceType, resourceId: string, locale: ContentLocale, sourceVersion: number) {
    const values = await this.repository.list(resourceType, resourceId);
    return values.find((value) => value.locale === locale && value.sourceVersion === sourceVersion) ?? null;
  }

  async assertWritable(resourceType: LocalizedResourceType, resourceId: string, sourceVersion: number, directory: ContentLocalizationResourceDirectory) {
    const source = await directory.get(resourceType, resourceId);
    if (!source) throw contentLocalizationResourceNotFound();
    if (source.version !== sourceVersion) throw contentLocalizationSourceChanged();
  }

  async assertResource(resourceType: LocalizedResourceType, resourceId: string, directory: ContentLocalizationResourceDirectory) {
    if (!await directory.get(resourceType, resourceId)) {
      throw contentLocalizationResourceNotFound();
    }
  }

  async project<T extends Record<string, unknown>>(resourceType: LocalizedResourceType, resourceId: string, locale: ContentLocale, sourceVersion: number, value: T, allowedFields: readonly string[]): Promise<T> {
    const localized = await this.resolve(resourceType, resourceId, locale, sourceVersion);
    if (!localized) return value;
    const fields = Object.fromEntries(Object.entries(localized.fields).filter(([key]) => allowedFields.includes(key)));
    return { ...value, ...fields };
  }
}

export interface ContentLocalizationResourceDirectory {
  get(resourceType: LocalizedResourceType, resourceId: string): Promise<{ version: number; allowedFields: readonly string[]; sourceFields: Record<string, string> } | null>;
}
