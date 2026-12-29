import { appError } from "../../shared/http/app-error.js";

export function contentLocalizationResourceNotFound() {
  return appError({
    code: "content_localization_resource_not_found",
    message: "Localized resource was not found.",
    statusCode: 404,
    category: "not_found",
    sourceLayer: "feature",
    retryable: false,
    nextAction: "refresh"
  });
}

export function contentLocalizationSourceChanged() {
  return appError({
    code: "content_localization_source_changed",
    message:
      "The source content changed. Refresh before saving a translation.",
    statusCode: 409,
    category: "state_conflict",
    sourceLayer: "feature",
    retryable: false,
    nextAction: "refresh"
  });
}

/** An admin saved this language while its automatic translation ran. */
export function contentLocalizationTranslationChanged() {
  return appError({
    code: "content_localization_translation_changed",
    message:
      "Someone saved this translation while the automatic one was being made. Theirs was kept.",
    statusCode: 409,
    category: "state_conflict",
    sourceLayer: "feature",
    retryable: false,
    nextAction: "refresh"
  });
}

export function contentLocalizationFieldsInvalid() {
  return appError({
    code: "content_localization_fields_invalid",
    message: "Translation contains unsupported fields.",
    statusCode: 400,
    category: "validation_error",
    sourceLayer: "feature",
    retryable: false,
    nextAction: "review_request"
  });
}
