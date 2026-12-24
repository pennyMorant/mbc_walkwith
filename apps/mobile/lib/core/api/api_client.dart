import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../config/app_config.dart';
import '../localization/app_content_locale.dart';
import 'api_client_support.dart';

final apiClientProvider = Provider<ApiClient>((ref) {
  final client = ApiClient(
    config: ref.watch(appConfigProvider),
    // The locale content is cached and refreshed in, read at each request.
    acceptLanguageProvider: ref.contentLocaleReader(),
  );
  ref.onDispose(client.dispose);
  return client;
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
  final StreamController<String> _rejectedAccessTokens =
      StreamController<String>.broadcast();

  /// Bearer tokens the backend rejected with 401 on any request.
  ///
  /// The member session owner listens here so an expired or revoked session
  /// signs the member out everywhere at once instead of each screen failing
  /// with a generic error.
  Stream<String> get rejectedAccessTokens => _rejectedAccessTokens.stream;

  void dispose() {
    unawaited(_rejectedAccessTokens.close());
  }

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
        // The backend broke its contract: reported, not retried.
        throw FormatException('Expected a JSON object response');
      }
      return data;
    } on DioException catch (error) {
      _reportRejectedAccessToken(error);
      throw apiErrorFromDioException(error);
    }
  }

  /// Only the backend rejects a token: a 401 page from a proxy or captive
  /// portal, without the backend's error body, keeps the session.
  void _reportRejectedAccessToken(DioException error) {
    final response = error.response;
    if (response?.statusCode != 401 ||
        backendErrorBody(response?.data) == null ||
        _rejectedAccessTokens.isClosed) {
      return;
    }
    final authorization = error.requestOptions.headers['authorization'];
    const scheme = 'Bearer ';
    if (authorization is! String || !authorization.startsWith(scheme)) {
      return;
    }
    final accessToken = authorization.substring(scheme.length);
    if (accessToken.isNotEmpty) {
      _rejectedAccessTokens.add(accessToken);
    }
  }
}

/// The content locale of the language the App shows, not the device's
/// first language: the backend localizes content in it. `apiClientProvider`
/// reads `appContentLocaleProvider` instead, which follows it.
String defaultAcceptLanguageProvider() => currentAppContentLocale();
