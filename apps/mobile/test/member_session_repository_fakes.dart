import 'dart:async';
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/session_store.dart';

const normalConfig = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: false,
);

const debugConfig = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: false,
  debugMemberAuthBypass: true,
  debugMemberAccessToken: 'debug-token',
);

class FakeSessionStore implements SessionStore {
  String? accessToken;
  String? memberProfileJson;

  /// Makes writing the profile fail, as secure storage can while the device
  /// is locked.
  bool profileWriteFails = false;

  @override
  Future<void> clearAccessToken() async {
    accessToken = null;
  }

  @override
  Future<void> clearMemberProfileJson() async {
    memberProfileJson = null;
  }

  @override
  Future<void> clearSession() async {
    await clearAccessToken();
    await clearMemberProfileJson();
  }

  @override
  Future<String?> readAccessToken() async {
    return accessToken;
  }

  @override
  Future<String?> readMemberProfileJson() async {
    return memberProfileJson;
  }

  @override
  Future<void> writeAccessToken(String accessToken) async {
    this.accessToken = accessToken;
  }

  @override
  Future<void> writeMemberProfileJson(String profileJson) async {
    if (profileWriteFails) {
      throw PlatformException(code: 'storage_unavailable');
    }
    memberProfileJson = profileJson;
  }
}

class MemberSessionDio {
  MemberSessionDio.success({Map<String, Object?> member = memberJson})
    : _statusCode = 200,
      _response = {
        'data': {'member': member},
        'meta': <String, Object?>{},
      } {
    _installInterceptor();
  }

  MemberSessionDio.error({
    required int statusCode,
    required String code,
    required String category,
  }) : _statusCode = statusCode,
       _response = {
         'error': {
           'code': code,
           'category': category,
           'sourceLayer': 'feature',
           'message': 'Session check failed.',
           'recoverable': true,
           'retryable': statusCode >= 500,
           'evidence': <String, Object?>{},
           'nextAction': statusCode == 401 ? 'sign_in' : 'retry',
           'details': <String, Object?>{},
         },
       } {
    _installInterceptor();
  }

  /// Answers every request with [body]: a proxy, firewall or captive portal
  /// page, or a malformed backend answer.
  MemberSessionDio.answer({required int statusCode, required Object body})
    : _statusCode = statusCode,
      _response = body {
    _installInterceptor();
  }

  MemberSessionDio.firebaseSession()
    : _statusCode = 200,
      _response = const {
        'data': {
          'status': 'signed_in',
          'provider': 'google',
          'session': {
            'accessToken': 'backend-member-token',
            'expiresInSeconds': 2592000,
            'member': memberJson,
          },
        },
        'meta': <String, Object?>{},
      } {
    _installInterceptor();
  }

  final Dio instance = Dio(BaseOptions(baseUrl: normalConfig.apiBaseUrl));
  final int _statusCode;
  final Object _response;
  String? lastPath;
  Object? lastData;
  int requestCount = 0;

  /// Holds every response until it completes.
  Completer<void>? gate;

  void _installInterceptor() {
    instance.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          requestCount += 1;
          await gate?.future;
          lastPath = options.path;
          lastData = options.data;
          final response = Response<Object?>(
            requestOptions: options,
            statusCode: _statusCode,
            data: _response,
          );
          if (_statusCode >= 400) {
            handler.reject(
              DioException(requestOptions: options, response: response),
            );
            return;
          }
          handler.resolve(response);
        },
      ),
    );
  }
}

const memberJson = <String, Object?>{
  'id': 'member-1',
  'email': 'member@example.com',
  'displayName': 'Member',
  'phone': null,
  'address': null,
  'faithStartYear': null,
  'baptizedYear': null,
  'joinedChurchAt': null,
  'emergencyContactName': null,
  'emergencyContactPhone': null,
  'status': 'active',
  'roles': <Object?>['member'],
  'appLocale': 'en',
  'fellowshipGroupId': null,
  'notificationSettings': <String, Object?>{
    'weeklyBulletin': true,
    'sermonPublished': true,
    'lifePostPublished': true,
    'prayerUpdates': false,
  },
  'updatedAt': '2026-05-01T18:00:00.000Z',
};

MemberSession cachedSession(String accessToken) {
  return MemberSession(
    accessToken: accessToken,
    member: MemberProfile.fromJson(memberJson),
  );
}

(ProviderContainer, FakeSessionStore) startupContainer(
  MemberSessionDio dio, {
  AppErrorReporter? reporter,
}) {
  final sessionStore = FakeSessionStore()
    ..accessToken = 'member-token'
    ..memberProfileJson = jsonEncode(memberJson);
  final apiClient = ApiClient(config: normalConfig, dio: dio.instance);
  final container = ProviderContainer(
    overrides: [
      apiClientProvider.overrideWithValue(apiClient),
      if (reporter != null)
        appErrorReporterProvider.overrideWithValue(reporter),
      memberSessionRepositoryProvider.overrideWithValue(
        MemberSessionRepository(
          errorReporter: reporter ?? LocalAppErrorReporter(logToConsole: false),
          apiClient: apiClient,
          storage: MemberSessionStorage(sessionStore),
        ),
      ),
    ],
  );
  return (container, sessionStore);
}

Future<void> waitUntil(bool Function() done) async {
  for (var turn = 0; turn < 50 && !done(); turn += 1) {
    await Future<void>.delayed(const Duration(milliseconds: 1));
  }
  expect(done(), isTrue);
}

/// Secure storage that cannot decrypt what it holds, as after a device
/// restore from a backup.
/// Fails to read, as the keychain does while the device is locked, until
/// [readable] is set.
class UnreadableSessionStore extends FakeSessionStore {
  bool readable = false;

  @override
  Future<String?> readAccessToken() async {
    if (!readable) {
      throw StateError('Secure storage cannot be read while locked.');
    }
    return super.readAccessToken();
  }
}
