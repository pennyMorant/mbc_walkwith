import '../api/api_error.dart';

/// How long to wait before Riverpod builds a failed provider again, or null
/// to keep the failure.
///
/// Riverpod's default retries any `Exception` ten times over about 40
/// seconds, and a screen shows loading for that whole time; with a
/// 10-second connect timeout an unreachable backend kept screens loading for
/// minutes. Only a request that may pass on a second try is retried, twice
/// and quickly: no response, a timeout, 429, 5xx, or an error the backend
/// marks retryable. Every other failure (4xx, a malformed response, local
/// storage, App code) shows at once with the screen's retry. A failed
/// session restore is restored again when the App resumes and from every
/// retry button.
Duration? appProviderRetry(int retryCount, Object error) {
  if (retryCount >= _retryDelays.length || !isTransientFailure(error)) {
    return null;
  }
  return _retryDelays[retryCount];
}

const _retryDelays = [Duration(milliseconds: 500), Duration(seconds: 2)];

/// Whether a request that failed with [error] may pass on a later try: no
/// response, a timeout, 429, 5xx, or an error the backend marks retryable.
bool isTransientFailure(Object error) {
  if (error is! ApiError) {
    return false;
  }
  final statusCode = error.statusCode;
  return statusCode == null ||
      statusCode == 408 ||
      statusCode == 429 ||
      statusCode >= 500 ||
      (error.retryable ?? false);
}
