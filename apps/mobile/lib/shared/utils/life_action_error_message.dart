import '../../core/api/api_error.dart';
import '../../core/identity/current_member.dart';

/// The message for a failed Life action. [signInRequired] is shown when a
/// member-only action found nobody signed in ([MemberSignInRequired]) or the
/// backend refused the member's session (category
/// `authentication_required`); without it, [fallback] is. [requestInvalid] is
/// shown for the backend's `validation_failed`: the request schema refused a
/// form the App's checks let through, and its message is developer text.
/// [featureDisabled] is shown for `feature_disabled`: an admin turned the
/// feature off.
String lifeActionErrorMessage(
  Object error, {
  required String fallback,
  String? signInRequired,
  String? requestInvalid,
  String? featureDisabled,
}) {
  if (error is MemberSignInRequired) {
    return signInRequired ?? fallback;
  }
  if (error is ApiError) {
    if (error.isAuthenticationRequired) {
      return signInRequired ?? fallback;
    }
    if (requestInvalid != null && error.isRequestSchemaRejection) {
      return requestInvalid;
    }
    if (featureDisabled != null && error.isFeatureDisabled) {
      return featureDisabled;
    }
    return error.userMessage ?? fallback;
  }
  return fallback;
}
