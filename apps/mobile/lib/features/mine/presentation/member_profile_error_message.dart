import '../../../core/api/api_error.dart';

/// The message for a failed profile save. [requestInvalid] is shown for the
/// backend's `validation_failed`: the request schema refused a form the
/// App's checks let through, and its message is developer text.
String memberProfileErrorMessage(
  Object error, {
  required String fallback,
  String? requestInvalid,
}) {
  if (error is ApiError) {
    if (requestInvalid != null && error.code == 'validation_failed') {
      return requestInvalid;
    }
    return error.userMessage ?? fallback;
  }
  return fallback;
}
