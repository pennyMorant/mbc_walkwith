import 'package:dio/dio.dart';

import 'api_error.dart';

Map<String, String> apiIdentityHeaders({
  String? accessToken,
  String? externalUserId,
}) {
  return {
    if (accessToken != null && accessToken.isNotEmpty)
      'authorization': 'Bearer $accessToken',
    if (externalUserId != null && externalUserId.isNotEmpty)
      'x-external-user-id': externalUserId,
  };
}

/// The backend's error body in a response's [data], or null for any other
/// answer. Every backend failure answers with an `error` object that has a
/// string `code` (`apiErrorSchema` in `packages/api_contracts`); a proxy,
/// gateway or captive portal page, HTML or JSON, does not.
Map<String, Object?>? backendErrorBody(Object? data) {
  if (data is! Map<String, Object?>) {
    return null;
  }
  final body = data['error'];
  if (body is Map<String, Object?> && body['code'] is String) {
    return body;
  }
  return null;
}

ApiError apiErrorFromDioException(DioException error) {
  final response = error.response;
  final data = response?.data;
  final requestIdFromHeader = response?.headers.value('x-request-id');

  final errorBody = backendErrorBody(data);
  if (errorBody != null) {
    final requestId =
        (data as Map<String, Object?>)['requestId'] as String? ??
        requestIdFromHeader;
    return ApiError(
      message: errorBody['message'] as String? ?? '',
      statusCode: response?.statusCode,
      requestId: requestId,
      code: errorBody['code'] as String?,
      category: apiErrorCategoryFromWire(errorBody['category'] as String?),
      sourceLayer: apiErrorSourceLayerFromWire(
        errorBody['sourceLayer'] as String?,
      ),
      recoverable: errorBody['recoverable'] as bool?,
      retryable: errorBody['retryable'] as bool?,
      evidence: _asMap(errorBody['evidence']),
      nextAction: errorBody['nextAction'] as String?,
      details: _asMap(errorBody['details']),
    );
  }

  final statusCode = response?.statusCode;
  if (response == null || statusCode == null) {
    return ApiError(
      message: error.message ?? 'Network request failed',
      requestId: requestIdFromHeader,
      code: ApiError.networkRequestFailedCode,
      category: ApiErrorCategory.network,
      sourceLayer: ApiErrorSourceLayer.external,
      recoverable: true,
      retryable: true,
      nextAction: 'retry',
    );
  }
  // An answer without the backend's error body: a proxy, gateway or captive
  // portal page, or a web server in front of the API. Its status is not the
  // backend's decision (see [ApiError.unexpectedResponseCode]). Only a
  // server-side failure may pass on a second try.
  final retryable = statusCode == 408 || statusCode == 429 || statusCode >= 500;
  return ApiError(
    message: error.message ?? 'Unexpected response ($statusCode)',
    statusCode: statusCode,
    requestId: requestIdFromHeader,
    code: ApiError.unexpectedResponseCode,
    category: retryable
        ? ApiErrorCategory.network
        : ApiErrorCategory.requestFailed,
    sourceLayer: ApiErrorSourceLayer.external,
    recoverable: retryable,
    retryable: retryable,
    nextAction: retryable ? 'retry' : null,
  );
}

String newApiRequestId() {
  return DateTime.now().microsecondsSinceEpoch.toRadixString(16);
}

Map<String, Object?> _asMap(Object? value) {
  if (value is Map<String, Object?>) {
    return value;
  }
  if (value is Map) {
    return value.map((key, value) => MapEntry(key.toString(), value));
  }
  return const {};
}
