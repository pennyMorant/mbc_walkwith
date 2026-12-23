import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/api/api_client_support.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/providers/provider_retry.dart';

void main() {
  test('ApiClient injects request id and accept language headers', () async {
    final requests = <RequestOptions>[];
    final dio = Dio(BaseOptions(baseUrl: _testAppConfig.apiBaseUrl));
    final client = ApiClient(
      config: _testAppConfig,
      dio: dio,
      acceptLanguageProvider: () => 'zh-Hans',
    );
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          requests.add(options);
          handler.resolve(
            Response<Object?>(
              requestOptions: options,
              statusCode: 200,
              data: const {'data': {}},
            ),
          );
        },
      ),
    );

    await client.getJsonMap('/settings/public');

    expect(requests, hasLength(1));
    expect(requests.single.headers['x-request-id'], isNotEmpty);
    expect(requests.single.headers['accept-language'], 'zh-Hans');
  });

  test('a success that is not a JSON object is a contract failure, not an '
      'ApiError', () async {
    final dio = Dio(BaseOptions(baseUrl: _testAppConfig.apiBaseUrl));
    final client = ApiClient(config: _testAppConfig, dio: dio);
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) => handler.resolve(
          Response<Object?>(
            requestOptions: options,
            statusCode: 200,
            data: '<html>captive portal</html>',
          ),
        ),
      ),
    );

    await expectLater(
      client.getJsonMap('/settings/public'),
      throwsFormatException,
    );
  });

  test('ApiClient preserves structured backend errors', () async {
    final dio = Dio(BaseOptions(baseUrl: _testAppConfig.apiBaseUrl));
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          handler.reject(
            DioException(
              requestOptions: options,
              response: Response<Object?>(
                requestOptions: options,
                statusCode: 409,
                data: const {
                  'error': {
                    'code': 'event_capacity_full',
                    'category': 'state_conflict',
                    'sourceLayer': 'feature',
                    'message': 'Event registration is full.',
                    'recoverable': true,
                    'retryable': false,
                    'evidence': {'eventId': 'event-1'},
                    'nextAction': 'refresh',
                    'details': {'remainingCount': 0},
                  },
                  'requestId': 'req-structured-error',
                },
              ),
            ),
          );
        },
      ),
    );

    final client = ApiClient(config: _testAppConfig, dio: dio);

    await expectLater(
      client.getJsonMap('/life/events/event-1'),
      throwsA(
        isA<ApiError>()
            .having((error) => error.code, 'code', 'event_capacity_full')
            .having((error) => error.category, 'category', 'state_conflict')
            .having((error) => error.sourceLayer, 'sourceLayer', 'feature')
            .having((error) => error.recoverable, 'recoverable', isTrue)
            .having((error) => error.retryable, 'retryable', isFalse)
            .having((error) => error.nextAction, 'nextAction', 'refresh')
            .having(
              (error) => error.requestId,
              'requestId',
              'req-structured-error',
            )
            .having(
              (error) => error.evidence['eventId'],
              'evidence.eventId',
              'event-1',
            )
            .having(
              (error) => error.details['remainingCount'],
              'details.remainingCount',
              0,
            )
            .having((error) => error.isStateConflict, 'isStateConflict', isTrue)
            .having((error) => error.isNotFound, 'isNotFound', isFalse)
            .having(
              (error) => error.hasCode(const {'event_capacity_full'}),
              'hasCode',
              isTrue,
            ),
      ),
    );
  });

  test('ApiClient reports bearer tokens rejected with 401', () async {
    final dio = Dio(BaseOptions(baseUrl: _testAppConfig.apiBaseUrl));
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          final status = options.path == '/member/forbidden' ? 403 : 401;
          handler.reject(
            DioException.badResponse(
              statusCode: status,
              requestOptions: options,
              response: Response<Object?>(
                requestOptions: options,
                statusCode: status,
                data: {
                  'error': {
                    'code': status == 401
                        ? 'member_session_invalid'
                        : 'member_permission_denied',
                    'message': 'Rejected.',
                  },
                },
              ),
            ),
          );
        },
      ),
    );
    final client = ApiClient(config: _testAppConfig, dio: dio);
    addTearDown(client.dispose);
    final rejected = <String>[];
    final subscription = client.rejectedAccessTokens.listen(rejected.add);
    addTearDown(subscription.cancel);

    await expectLater(
      client.getJsonMapWithBearer('/member/profile', 'expired-token'),
      throwsA(isA<ApiError>()),
    );
    await expectLater(
      client.getJsonMapWithIdentity('/member/notes', accessToken: 'stale'),
      throwsA(isA<ApiError>()),
    );
    // A 401 without a bearer token is a credential failure, not an expired
    // session, and a 403 is a per-resource permission decision.
    await expectLater(
      client.postJsonMap('/member/auth/login', const {}),
      throwsA(isA<ApiError>()),
    );
    await expectLater(
      client.getJsonMapWithBearer('/member/forbidden', 'live-token'),
      throwsA(isA<ApiError>()),
    );
    await Future<void>.delayed(Duration.zero);

    expect(rejected, ['expired-token', 'stale']);
  });

  test('ApiError exposes shared category helpers', () {
    const missing = ApiError(
      message: 'Missing',
      statusCode: 404,
      code: 'life_post_not_found',
      category: 'not_found',
    );
    const auth = ApiError(
      message: 'Sign in',
      statusCode: 401,
      category: 'authentication_required',
    );
    const capability = ApiError(
      message: 'Provider failed',
      category: 'external_dependency_failed',
      sourceLayer: 'capability',
    );

    expect(missing.isNotFound, isTrue);
    expect(missing.hasCode(const {'life_post_not_found'}), isTrue);
    expect(auth.isAuthenticationRequired, isTrue);
    expect(capability.isCapabilityFailure, isTrue);
  });

  test('userMessage is the backend message and never HTTP client text', () {
    const backend = ApiError(
      message: 'Event registration is full.',
      statusCode: 409,
      code: 'event_capacity_full',
      requestId: 'req-hidden',
    );
    final offline = apiErrorFromDioException(
      DioException(
        requestOptions: RequestOptions(path: '/v1/giving/funds'),
        type: DioExceptionType.connectionError,
        message: 'The connection errored: Connection refused',
      ),
    );
    final proxyPage = apiErrorFromDioException(
      DioException.badResponse(
        statusCode: 502,
        requestOptions: RequestOptions(path: '/v1/giving/funds'),
        response: Response(
          requestOptions: RequestOptions(path: '/v1/giving/funds'),
          statusCode: 502,
          data: '<html>Bad Gateway</html>',
        ),
      ),
    );

    expect(backend.userMessage, 'Event registration is full.');
    expect(offline.userMessage, isNull);
    expect(offline.message, contains('Connection refused'));
    expect(proxyPage.statusCode, 502);
    expect(proxyPage.userMessage, isNull);
    expect(proxyPage.retryable, isTrue);
  });

  test('an answer without the backend error body is retried only for a '
      'server failure', () {
    ApiError answer(int statusCode, Object? data) => apiErrorFromDioException(
      DioException.badResponse(
        statusCode: statusCode,
        requestOptions: RequestOptions(path: '/v1/unknown'),
        response: Response(
          requestOptions: RequestOptions(path: '/v1/unknown'),
          statusCode: statusCode,
          data: data,
        ),
      ),
    );

    final missingRoute = answer(404, {
      'message': 'Route GET:/v1/unknown not found',
      'error': 'Not Found',
      'statusCode': 404,
    });
    final tooLarge = answer(413, '<html>Request Entity Too Large</html>');

    expect(missingRoute.userMessage, isNull);
    expect(tooLarge.retryable, isFalse);
    expect(appProviderRetry(0, tooLarge), isNull);
    expect(appProviderRetry(0, answer(503, '<html></html>')), isNotNull);
  });
}

const _testAppConfig = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: true,
);
