import '../../core/api/api_error.dart';

/// The backend's message for the member ([ApiError.userMessage]) when
/// [error] carries one; otherwise [fallback], the screen's own copy: a
/// failure in the App, no answer, or a backend message not written for
/// members (developer text, a masked 5xx).
///
/// For screens that show any failure the same way. `actionErrorMessage`
/// adds sign-in, request-schema, feature-switch and submission-conflict copy
/// for actions.
String backendMessageOr(Object error, {required String fallback}) {
  if (error is ApiError) {
    return error.userMessage ?? fallback;
  }
  return fallback;
}
