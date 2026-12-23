import '../../../core/api/api_error.dart';

String memberProfileErrorMessage(Object error, {required String fallback}) {
  if (error is ApiError) {
    return error.userMessage ?? fallback;
  }
  return fallback;
}
