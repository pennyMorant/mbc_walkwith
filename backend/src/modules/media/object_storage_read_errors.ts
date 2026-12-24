import { appError } from "../../shared/http/app-error.js";

// Reading a stored object fails in two ways that callers must tell apart:
// the object is not there (the record points at nothing, a 404 for the
// client), or the store could not answer (a retryable 503). Only the first
// is "not found"; a denied credential, throttling, a provider 5xx or a
// network failure is the store's failure, not a missing file.

type S3ErrorShape = {
  name?: unknown;
  $metadata?: { httpStatusCode?: unknown };
};

/**
 * Whether an S3 (R2) error says the object does not exist: `NoSuchKey`
 * (GetObject), `NotFound` (HeadObject) or another HTTP 404, except
 * `NoSuchBucket`, which is a configuration fault.
 */
export function isMissingS3Object(error: unknown) {
  const { name, $metadata } = (error ?? {}) as S3ErrorShape;
  if (name === "NoSuchKey" || name === "NotFound") {
    return true;
  }
  return $metadata?.httpStatusCode === 404 && name !== "NoSuchBucket";
}

/** Whether a filesystem error says the file does not exist (ENOENT only). */
export function isMissingLocalFile(error: unknown) {
  return (error as NodeJS.ErrnoException | undefined)?.code === "ENOENT";
}

/**
 * The store could not read an object that may exist. `details` (the
 * provider's error text) only reach the error log; `evidence` names the
 * driver and the provider's status, never the storage path.
 */
export function objectReadFailed(
  storageDriver: "local" | "s3",
  error: unknown
) {
  const { name, $metadata } = (error ?? {}) as S3ErrorShape;
  const providerStatus =
    typeof $metadata?.httpStatusCode === "number"
      ? $metadata.httpStatusCode
      : null;
  return appError({
    code: "object_read_failed",
    category: "external_dependency_failed",
    sourceLayer: "capability",
    statusCode: 503,
    message: "Stored object could not be read.",
    recoverable: true,
    retryable: true,
    evidence: { storageDriver, providerStatus },
    nextAction: "retry",
    details: {
      ...(typeof name === "string" ? { name } : {}),
      ...(error instanceof Error ? { message: error.message } : {}),
      ...((error as NodeJS.ErrnoException | undefined)?.code
        ? { code: (error as NodeJS.ErrnoException).code }
        : {})
    }
  });
}
