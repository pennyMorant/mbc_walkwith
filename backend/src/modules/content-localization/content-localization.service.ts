import type { AdminPermission, ContentLocale, ContentLocalizationUpsert, LocalizedContent, LocalizedResourceType } from "@mbc/api-contracts";
import { contentLocalizationUpdateAudit } from "./content_localization_audit.js";
import {
  contentLocalizationFieldsInvalid,
  contentLocalizationResourceNotFound,
  contentLocalizationSourceChanged,
  contentLocalizationTranslationChanged
} from "./content_localization_errors.js";
import type { ContentLocalizationRepository, ContentLocalizationWriteInput, ReplaceableTranslation } from "./content-localization.repository.js";

export class ContentLocalizationService {
  constructor(private readonly repository: ContentLocalizationRepository) {}
  list(resourceType: LocalizedResourceType, resourceId: string) { return this.repository.list(resourceType, resourceId); }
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
    return this.save(resourceType, resourceId, input, actorAdminUserId);
  }

  /**
   * An automatic translation, audited in its transaction. Making it takes
   * long: a source edited since then refuses it, and so does a translation
   * an admin saved since then, which stays.
   */
  saveGenerated(
    resourceType: LocalizedResourceType,
    resourceId: string,
    input: ContentLocalizationWriteInput,
    actorAdminUserId: string,
    replaceable: ReplaceableTranslation
  ): Promise<LocalizedContent> {
    return this.save(resourceType, resourceId, input, actorAdminUserId, replaceable);
  }

  private async save(
    resourceType: LocalizedResourceType,
    resourceId: string,
    input: ContentLocalizationWriteInput,
    actorAdminUserId: string,
    replaceable?: ReplaceableTranslation
  ): Promise<LocalizedContent> {
    const result = await this.repository.saveForSource(
      resourceType,
      resourceId,
      input,
      () => contentLocalizationUpdateAudit(actorAdminUserId, resourceType, resourceId, input),
      replaceable
    );
    if (result.outcome === "source_missing") {
      throw contentLocalizationResourceNotFound();
    }
    if (result.outcome === "source_changed") {
      throw contentLocalizationSourceChanged();
    }
    if (result.outcome === "admin_translation_changed") {
      throw contentLocalizationTranslationChanged();
    }
    return result.localized;
  }

  async resolve(resourceType: LocalizedResourceType, resourceId: string, locale: ContentLocale, sourceVersion: number) {
    const values = await this.repository.list(resourceType, resourceId);
    const localized = values.find((value) => value.locale === locale && value.sourceVersion === sourceVersion);
    if (!localized) return null;
    // A field left empty reads as the source, never as nothing.
    const fields = Object.fromEntries(Object.entries(localized.fields).filter(([, text]) => text.trim()));
    return { ...localized, fields };
  }

  /** The source to translate, at the version the admin saw. */
  async writableSource(resourceType: LocalizedResourceType, resourceId: string, sourceVersion: number, directory: ContentLocalizationResourceDirectory) {
    const source = await directory.get(resourceType, resourceId);
    if (!source) throw contentLocalizationResourceNotFound();
    if (source.version !== sourceVersion) throw contentLocalizationSourceChanged();
    return source;
  }

  async requireResource(resourceType: LocalizedResourceType, resourceId: string, directory: ContentLocalizationResourceDirectory) {
    const source = await directory.get(resourceType, resourceId);
    if (!source) throw contentLocalizationResourceNotFound();
    return source;
  }

  async project<T extends Record<string, unknown>>(resourceType: LocalizedResourceType, resourceId: string, locale: ContentLocale, sourceVersion: number, value: T, allowedFields: readonly string[]): Promise<T> {
    const localized = await this.resolve(resourceType, resourceId, locale, sourceVersion);
    if (!localized) return value;
    const fields = Object.fromEntries(Object.entries(localized.fields).filter(([key]) => allowedFields.includes(key)));
    return { ...value, ...fields };
  }
}

export interface ContentLocalizationResourceDirectory {
  get(resourceType: LocalizedResourceType, resourceId: string): Promise<{
    version: number;
    /** What a change of it takes beside editing, once visitors read it. */
    publishPermission: AdminPermission | null;
    allowedFields: readonly string[];
    sourceFields: Record<string, string>;
  } | null>;
}
