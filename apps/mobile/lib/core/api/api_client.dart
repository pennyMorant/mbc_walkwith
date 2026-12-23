import 'dart:ui' as ui;

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../config/app_config.dart';
import 'api_error.dart';
import 'api_client_support.dart';

final apiClientProvider = Provider<ApiClient>((ref) {
  return ApiClient(config: ref.watch(appConfigProvider));
});

class ApiClient {
  ApiClient({
    required this.config,
    Dio? dio,
    String Function()? acceptLanguageProvider,
  }) : _acceptLanguageProvider =
           acceptLanguageProvider ?? defaultAcceptLanguageProvider,
       _dio =
           dio ??
           Dio(
             BaseOptions(
               baseUrl: config.apiBaseUrl,
               connectTimeout: const Duration(seconds: 10),
               receiveTimeout: const Duration(seconds: 20),
               sendTimeout: const Duration(seconds: 10),
               responseType: ResponseType.json,
               headers: const {
                 Headers.acceptHeader: 'application/json',
                 Headers.contentTypeHeader: 'application/json',
               },
             ),
           ) {
    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          options.headers['x-request-id'] = newApiRequestId();
          final acceptLanguage = _acceptLanguageProvider().trim();
          if (acceptLanguage.isNotEmpty) {
            options.headers['accept-language'] ??= acceptLanguage;
          }
          handler.next(options);
        },
      ),
    );
  }

  final AppConfig config;
  final Dio _dio;
  final String Function() _acceptLanguageProvider;

  Future<Map<String, Object?>> getJsonMap(String path) {
    return _send(() => _dio.get<Object?>(path));
  }

  Future<Map<String, Object?>> getJsonMapWithIdentity(
    String path, {
    String? accessToken,
    String? externalUserId,
  }) {
    return _send(
      () => _dio.get<Object?>(
        path,
        options: _identityOptions(accessToken, externalUserId),
      ),
    );
  }

  Future<Map<String, Object?>> postJsonMap(
    String path,
    Map<String, Object?> body,
  ) {
    return _send(() => _dio.post<Object?>(path, data: body));
  }

  Future<Map<String, Object?>> putJsonMap(
    String path,
    Map<String, Object?> body,
  ) {
    return _send(() => _dio.put<Object?>(path, data: body));
  }

  Future<Map<String, Object?>> putJsonMapWithBearer(
    String path,
    Map<String, Object?> body,
    String accessToken,
  ) {
    return _send(
      () => _dio.put<Object?>(
        path,
        data: body,
        options: _bearerOptions(accessToken),
      ),
    );
  }

  Future<Map<String, Object?>> patchJsonMapWithBearer(
    String path,
    Map<String, Object?> body,
    String accessToken,
  ) {
    return _send(
      () => _dio.patch<Object?>(
        path,
        data: body,
        options: _bearerOptions(accessToken),
      ),
    );
  }

  Future<Map<String, Object?>> getJsonMapWithBearer(
    String path,
    String accessToken,
  ) {
    return _send(
      () => _dio.get<Object?>(path, options: _bearerOptions(accessToken)),
    );
  }

  Future<Map<String, Object?>> postJsonMapWithBearer(
    String path,
    Map<String, Object?> body,
    String accessToken,
  ) {
    return _send(
      () => _dio.post<Object?>(
        path,
        data: body,
        options: _bearerOptions(accessToken),
      ),
    );
  }

  Future<Map<String, Object?>> postJsonMapWithIdentity(
    String path,
    Map<String, Object?> body, {
    String? accessToken,
    String? externalUserId,
  }) {
    return _send(
      () => _dio.post<Object?>(
        path,
        data: body,
        options: _identityOptions(accessToken, externalUserId),
      ),
    );
  }

  Future<Map<String, Object?>> patchJsonMapWithIdentity(
    String path,
    Map<String, Object?> body, {
    String? accessToken,
    String? externalUserId,
  }) {
    return _send(
      () => _dio.patch<Object?>(
        path,
        data: body,
        options: _identityOptions(accessToken, externalUserId),
      ),
    );
  }

  Future<Map<String, Object?>> deleteJsonMapWithIdentity(
    String path, {
    String? accessToken,
    String? externalUserId,
  }) {
    return _send(
      () => _dio.delete<Object?>(
        path,
        options: _identityOptions(accessToken, externalUserId),
      ),
    );
  }

  Options _bearerOptions(String accessToken) {
    return Options(headers: {'authorization': 'Bearer $accessToken'});
  }

  Options _identityOptions(String? accessToken, String? externalUserId) {
    return Options(
      headers: apiIdentityHeaders(
        accessToken: accessToken,
        externalUserId: externalUserId,
      ),
    );
  }

  Future<Map<String, Object?>> _send(
    Future<Response<Object?>> Function() request,
  ) async {
    try {
      final response = await request();
      final data = response.data;
      if (data is! Map<String, Object?>) {
        throw const ApiError(message: 'Expected JSON object response');
      }
      return data;
    } on DioException catch (error) {
      throw apiErrorFromDioException(error);
    }
  }
}

String defaultAcceptLanguageProvider() {
  return ui.PlatformDispatcher.instance.locale.toLanguageTag();
}
