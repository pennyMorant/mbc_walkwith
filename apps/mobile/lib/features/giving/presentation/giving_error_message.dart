import '../../../core/api/api_error.dart';

/// The message for a failed giving read or action. [featureDisabled] is
/// shown for `feature_disabled`: an admin turned giving off.
String givingErrorMessage(
  Object error, {
  required String fallback,
  String? featureDisabled,
}) {
  if (error is ApiError) {
    if (featureDisabled != null && error.isFeatureDisabled) {
      return featureDisabled;
    }
    return error.userMessage ?? fallback;
  }
  return fallback;
}
