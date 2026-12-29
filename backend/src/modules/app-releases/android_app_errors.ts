import { appError } from "../../shared/http/app-error.js";

export function androidAppNameInvalid(name: string) {
  return appError({
    code: "android_app_name_invalid",
    category: "validation_error",
    sourceLayer: "feature",
    statusCode: 400,
    message: `"${name}" is not named like walkwith-1.0.0-2.apk (version, build number).`,
    recoverable: true,
    retryable: false,
    nextAction: "review_request"
  });
}

export function androidAppNotNewer(build: number, presentBuild: number) {
  return appError({
    code: "android_app_not_newer",
    category: "state_conflict",
    sourceLayer: "feature",
    statusCode: 409,
    message: `Build ${build} is not newer than the published build ${presentBuild}; phones would refuse it.`,
    recoverable: true,
    retryable: false,
    evidence: { build, presentBuild },
    nextAction: "review_request"
  });
}

export function androidAppFileInvalid(name: string) {
  return appError({
    code: "android_app_file_invalid",
    category: "validation_error",
    sourceLayer: "feature",
    statusCode: 400,
    message: `"${name}" is not an Android app file.`,
    recoverable: true,
    retryable: false,
    nextAction: "review_request"
  });
}

/** The site still offers the version before. */
export function androidAppNotStored(reason: string, cause?: unknown) {
  return Object.assign(
    appError({
      code: "android_app_not_stored",
      category: "external_dependency_failed",
      sourceLayer: "capability",
      statusCode: 502,
      message: `The file could not be published: ${reason}`,
      recoverable: true,
      retryable: true,
      nextAction: "retry"
    }),
    { cause }
  );
}

export function androidAppStorageMissing() {
  return appError({
    code: "android_app_storage_missing",
    category: "configuration_missing",
    sourceLayer: "capability",
    statusCode: 503,
    message: "The public storage is not set (mbcwalkwith storage).",
    recoverable: true,
    retryable: false,
    nextAction: "contact_admin"
  });
}
