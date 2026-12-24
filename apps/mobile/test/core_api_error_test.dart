import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/api/api_client_support.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/providers/provider_retry.dart';
import 'package:mbc_walkwith/features/giving/presentation/giving_error_message.dart';
import 'package:mbc_walkwith/features/member_auth/presentation/member_auth_error_message.dart';
import 'package:mbc_walkwith/features/mine/presentation/member_profile_error_message.dart';
import 'package:mbc_walkwith/features/notifications/presentation/notification_error_message.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/reading_plan_action_error_message.dart';
import 'package:mbc_walkwith/l10n/app_localizations_en.dart';
import 'package:mbc_walkwith/shared/utils/ai_error_messages.dart';
import 'package:mbc_walkwith/shared/utils/action_error_message.dart';

void main() {
  test('only a refusal whose nextAction is refresh asks to refresh', () {
    ApiError withNextAction(String? nextAction) => ApiError(
      message: 'Refused.',
      statusCode: 409,
      code: 'state_changed',
      nextAction: nextAction,
    );

    expect(withNextAction('refresh').asksToRefresh, isTrue);
    for (final other in ['retry', 'sign_in', 'Refresh', '', null]) {
      expect(withNextAction(other).asksToRefresh, isFalse, reason: '$other');
    }
  });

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
            .having(
              (error) => error.category,
              'category',
              ApiErrorCategory.stateConflict,
            )
            .having(
              (error) => error.sourceLayer,
              'sourceLayer',
              ApiErrorSourceLayer.feature,
            )
            .having((error) => error.recoverable, 'recoverable', isTrue)
            .having((error) => error.retryable, 'retryable', isFalse)
            .having((error) => error.nextAction, 'nextAction', 'refresh')
            .having((error) => error.asksToRefresh, 'asksToRefresh', isTrue)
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
      category: ApiErrorCategory.notFound,
    );
    const auth = ApiError(
      message: 'Sign in',
      statusCode: 401,
      category: ApiErrorCategory.authenticationRequired,
    );
    const capability = ApiError(
      message: 'Provider failed',
      category: ApiErrorCategory.externalDependencyFailed,
      sourceLayer: ApiErrorSourceLayer.capability,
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

  test('a backend 5xx has no member message, so screens show their own '
      'copy', () {
    final serverFailure = apiErrorFromDioException(
      DioException.badResponse(
        statusCode: 503,
        requestOptions: RequestOptions(path: '/v1/giving/checkout'),
        response: Response(
          requestOptions: RequestOptions(path: '/v1/giving/checkout'),
          statusCode: 503,
          data: const {
            'error': {
              'code': 'notification_provider_unavailable',
              'category': 'external_dependency_failed',
              'message': 'Internal server error.',
              'retryable': true,
            },
          },
        ),
      ),
    );
    final l10n = AppLocalizationsEn();

    expect(serverFailure.code, 'notification_provider_unavailable');
    expect(serverFailure.userMessage, isNull);
    for (final message in [
      givingErrorMessage(serverFailure, fallback: 'screen copy'),
      memberProfileErrorMessage(serverFailure, fallback: 'screen copy'),
      memberAuthErrorMessage(serverFailure, fallback: 'screen copy'),
      notificationErrorMessage(serverFailure, fallback: 'screen copy'),
      actionErrorMessage(serverFailure, fallback: 'screen copy'),
    ]) {
      expect(message, 'screen copy');
    }
    expect(
      readingPlanActionErrorMessage(l10n, serverFailure),
      l10n.readingPlanActionError,
    );
    expect(
      aiUserFacingErrorMessage(
        l10n,
        const ApiError(
          message: 'Internal server error.',
          statusCode: 500,
          code: 'internal_error',
          category: ApiErrorCategory.internalError,
        ),
      ),
      l10n.aiStudyProviderFailed,
    );
  });

  test('the backend\'s developer text for a generic 4xx is never shown', () {
    // Messages as `request_validation.ts` and `error-handler.ts` send them.
    const generic = {
      'validation_failed': (400, 'Request validation failed.'),
      'route_not_found': (404, 'Endpoint not found.'),
      'bad_request': (400, 'Body cannot be empty when content-type is set'),
      'auth_required': (401, 'Unauthorized'),
      'forbidden': (403, 'Forbidden'),
      'not_found': (404, 'Not Found'),
      'request_failed': (413, 'Request body is too large'),
    };
    final l10n = AppLocalizationsEn();
    for (final MapEntry(key: code, value: (status, message))
        in generic.entries) {
      final error = apiErrorFromDioException(
        DioException.badResponse(
          statusCode: status,
          requestOptions: RequestOptions(path: '/v1/me/profile'),
          response: Response(
            requestOptions: RequestOptions(path: '/v1/me/profile'),
            statusCode: status,
            data: {
              'error': {'code': code, 'message': message},
            },
          ),
        ),
      );
      expect(error.code, code);
      expect(error.userMessage, isNull, reason: code);
      for (final shown in [
        givingErrorMessage(error, fallback: 'screen copy'),
        memberProfileErrorMessage(error, fallback: 'screen copy'),
        memberAuthErrorMessage(error, fallback: 'screen copy'),
        notificationErrorMessage(error, fallback: 'screen copy'),
        actionErrorMessage(error, fallback: 'screen copy'),
      ]) {
        expect(shown, 'screen copy', reason: code);
      }
      expect(
        readingPlanActionErrorMessage(l10n, error),
        l10n.readingPlanActionError,
        reason: code,
      );
    }
    // A feature's own code keeps the message written for members.
    expect(
      const ApiError(
        message: 'This group is full.',
        statusCode: 409,
        code: 'group_capacity_full',
      ).userMessage,
      'This group is full.',
    );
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
    expect(missingRoute.code, ApiError.unexpectedResponseCode);
    expect(tooLarge.retryable, isFalse);
    expect(appProviderRetry(0, tooLarge), isNull);
    expect(appProviderRetry(0, answer(503, '<html></html>')), isNotNull);
  });

  test('a status without the backend error body is not the backend\'s '
      'decision', () {
    ApiError page(int statusCode, Object? data) => apiErrorFromDioException(
      DioException.badResponse(
        statusCode: statusCode,
        requestOptions: RequestOptions(path: '/v1/member/auth/me'),
        response: Response(
          requestOptions: RequestOptions(path: '/v1/member/auth/me'),
          statusCode: statusCode,
          data: data,
        ),
      ),
    );

    for (final data in <Object?>[
      '<html>Access denied</html>',
      {'message': 'Forbidden'},
      {'error': 'Forbidden', 'statusCode': 403},
    ]) {
      expect(
        page(401, data).isAuthenticationRequired,
        isFalse,
        reason: '$data',
      );
      expect(page(403, data).isPermissionDenied, isFalse, reason: '$data');
      expect(page(404, data).isNotFound, isFalse, reason: '$data');
      expect(page(400, data).isValidationFailure, isFalse, reason: '$data');
      expect(page(409, data).isStateConflict, isFalse, reason: '$data');
    }
    // The backend's own answers keep matching by status.
    final backend = page(404, {
      'error': {'code': 'sermon_not_found', 'message': 'Sermon not found.'},
    });
    expect(backend.isNotFound, isTrue);
    expect(backend.userMessage, 'Sermon not found.');
  });

  test('route_not_found is not a missing resource', () {
    final missingRoute = apiErrorFromDioException(
      DioException.badResponse(
        statusCode: 404,
        requestOptions: RequestOptions(path: '/v1/new-feature'),
        response: Response(
          requestOptions: RequestOptions(path: '/v1/new-feature'),
          statusCode: 404,
          data: const {
            'error': {
              'code': 'route_not_found',
              'category': 'not_found',
              'message': 'Endpoint not found.',
            },
          },
        ),
      ),
    );

    expect(missingRoute.code, ApiError.routeNotFoundCode);
    expect(missingRoute.isNotFound, isFalse);
  });

  test('only validation_failed is the request schema refusing the request', () {
    const schemaRejection = ApiError(
      message: 'Request validation failed.',
      statusCode: 400,
      code: 'validation_failed',
      category: ApiErrorCategory.validationError,
    );
    // A feature's own 400 is a validation failure the screen explains, not
    // the App and the contract disagreeing.
    const featureRefusal = ApiError(
      message: 'The party size is not allowed.',
      statusCode: 400,
      code: 'event_party_size_invalid',
      category: ApiErrorCategory.validationError,
    );
    const genericBadRequest = ApiError(
      message: 'Body cannot be empty when content-type is set',
      statusCode: 400,
      code: 'bad_request',
      category: ApiErrorCategory.validationError,
    );

    expect(schemaRejection.code, ApiError.validationFailedCode);
    expect(schemaRejection.isRequestSchemaRejection, isTrue);
    for (final error in [featureRefusal, genericBadRequest]) {
      expect(error.isValidationFailure, isTrue, reason: error.code);
      expect(error.isRequestSchemaRejection, isFalse, reason: error.code);
    }
  });

  test('a 401 page without the backend error body does not reject the '
      'token', () async {
    final dio = Dio(BaseOptions(baseUrl: _testAppConfig.apiBaseUrl));
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          handler.reject(
            DioException.badResponse(
              statusCode: 401,
              requestOptions: options,
              response: Response<Object?>(
                requestOptions: options,
                statusCode: 401,
                data: options.path == '/member/html'
                    ? '<html>Sign in to the Wi-Fi</html>'
                    : const {'message': 'Unauthorized'},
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

    for (final path in ['/member/html', '/member/json']) {
      await expectLater(
        client.getJsonMapWithBearer(path, 'live-token'),
        throwsA(
          isA<ApiError>()
              .having((error) => error.code, 'code', 'unexpected_response')
              .having((error) => error.isAuthenticationRequired, 'auth', false),
        ),
      );
    }
    await Future<void>.delayed(Duration.zero);

    expect(rejected, isEmpty);
  });
}

const _testAppConfig = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: true,
);
