import '../../../core/api/api_error.dart';
import '../../../l10n/app_localizations.dart';

/// The message for a failed event registration or check-in request that
/// has no copy of its own.
///
/// A request that got no answer, an answer without the backend's error body,
/// or a failure the backend marks retryable asks the member to try again.
/// Any other backend failure shows the backend's message, and [fallback]
/// when it has none.
String eventErrorFallbackMessage(
  AppLocalizations l10n,
  ApiError error, {
  required String fallback,
}) {
  if (error.retryable == true ||
      error.hasCode(const {
        ApiError.networkRequestFailedCode,
        ApiError.unexpectedResponseCode,
      })) {
    return l10n.eventRequestRetry;
  }
  return error.userMessage ?? fallback;
}
