import '../../../core/api/api_error.dart';

String memberAuthErrorMessage(Object error, {required String fallback}) {
  if (error is ApiError) {
    return error.userMessage ?? fallback;
  }
  return fallback;
}
