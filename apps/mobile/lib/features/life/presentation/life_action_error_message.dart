import '../../../core/api/api_error.dart';
import '../../../core/identity/current_member.dart';

/// The message for a failed Life action. [signInRequired] is shown when a
/// member-only action found nobody signed in ([MemberSignInRequired]).
String lifeActionErrorMessage(
  Object error, {
  required String fallback,
  String? signInRequired,
}) {
  if (error is MemberSignInRequired && signInRequired != null) {
    return signInRequired;
  }
  if (error is ApiError && error.message.trim().isNotEmpty) {
    return error.message;
  }
  return fallback;
}
