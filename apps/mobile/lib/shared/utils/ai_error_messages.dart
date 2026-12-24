import '../../core/api/api_error.dart';
import '../../l10n/app_localizations.dart';
import '../domain/request_text_limit.dart';

String aiUserFacingErrorMessage(AppLocalizations l10n, Object error) {
  if (error is RequestTextTooLong) {
    return l10n.textTooLongError(error.max);
  }
  if (error is ApiError) {
    if (error.hasCode({'ai_provider_disabled', 'ai_provider_misconfigured'})) {
      return l10n.aiStudyProviderDisabled;
    }
    if (error.hasCode({'ai_rate_limited'})) {
      return l10n.aiStudyRateLimited;
    }
    if (error.isAuthenticationRequired) {
      return l10n.aiStudySignInBody;
    }
    if (error.isCapabilityFailure ||
        _providerFailureCategories.contains(error.category)) {
      return l10n.aiStudyProviderFailed;
    }
    return error.userMessage ?? l10n.aiStudyProviderFailed;
  }
  return l10n.aiStudyProviderFailed;
}

/// The AI provider failed to answer (`sourceLayer: external`, so not a
/// capability failure); the backend's message for these is developer text.
const _providerFailureCategories = {
  ApiErrorCategory.providerRequestFailed,
  ApiErrorCategory.providerTimeout,
  ApiErrorCategory.providerNetworkFailed,
  ApiErrorCategory.providerResponseInvalid,
};
