import '../../core/api/api_error.dart';
import '../../core/identity/current_member.dart';

/// The message for a failed Life action. [signInRequired] is shown when a
/// member-only action found nobody signed in ([MemberSignInRequired]).
/// [requestInvalid] is shown for the backend's `validation_failed`: the
/// request schema refused a form the App's checks let through, and its
/// message is developer text.
String lifeActionErrorMessage(
  Object error, {
  required String fallback,
  String? signInRequired,
  String? requestInvalid,
}) {
  if (error is MemberSignInRequired && signInRequired != null) {
    return signInRequired;
  }
  if (error is ApiError) {
    if (requestInvalid != null && error.code == 'validation_failed') {
      return requestInvalid;
    }
    return error.userMessage ?? fallback;
  }
  return fallback;
}
