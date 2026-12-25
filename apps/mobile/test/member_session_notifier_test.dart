import 'dart:async';
import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/identity/member_session_storage.dart';
import 'package:mbc_walkwith/core/identity/pending_sign_out.dart';
import 'package:mbc_walkwith/core/storage/session_store.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

late SharedPreferences _preferences;

void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    _preferences = await SharedPreferences.getInstance();
  });

  test('login adopts the issued session without another restore', () async {
    final backend = _FakeMemberBackend();
    final store = _MemorySessionStore();
    final container = _container(backend, store);

    expect(await container.read(memberSessionProvider.future), isNull);
    final session = await container
        .read(memberSessionProvider.notifier)
        .login(email: 'member@example.com', password: 'secret');

    expect(session.accessToken, 'token-a');
    expect(container.read(memberSessionProvider).value?.accessToken, 'token-a');
    expect(store.accessToken, 'token-a');
    expect(backend.paths.where((path) => path == '/member/auth/me'), isEmpty);
  });

  test('a rejected current token signs the member out everywhere', () async {
    final backend = _FakeMemberBackend();
    final store = _MemorySessionStore()..accessToken = 'token-a';
    backend.validTokens.add('token-a');
    final container = _container(backend, store);
    expect(
      (await container.read(memberSessionProvider.future))?.accessToken,
      'token-a',
    );
    backend.rejectedTokens.add('token-a');

    await expectLater(
      container
          .read(apiClientProvider)
          .getJsonMapWithBearer('/member/groups', 'token-a'),
      throwsA(isA<ApiError>()),
    );
    await _settle();

    expect(container.read(memberSessionProvider).value, isNull);
    expect(store.accessToken, isNull);
    expect(store.memberProfileJson, isNull);
  });

  test('a late rejection from an earlier session is ignored', () async {
    final backend = _FakeMemberBackend()..rejectedTokens.add('token-old');
    final store = _MemorySessionStore();
    final container = _container(backend, store);
    await container.read(memberSessionProvider.future);
    await container
        .read(memberSessionProvider.notifier)
        .login(email: 'member@example.com', password: 'secret');

    await expectLater(
      container
          .read(apiClientProvider)
          .getJsonMapWithBearer('/member/groups', 'token-old'),
      throwsA(isA<ApiError>()),
    );
    await _settle();

    expect(container.read(memberSessionProvider).value?.accessToken, 'token-a');
    expect(store.accessToken, 'token-a');
  });

  test('a late rejection of the token being replaced keeps the newer '
      'stored session', () async {
    final backend = _FakeMemberBackend()..validTokens.add('token-old');
    final store = _MemorySessionStore()
      ..accessToken = 'token-old'
      ..memberProfileJson = jsonEncode(_memberJson);
    final container = _container(backend, store);
    await container.read(memberSessionProvider.future);
    await _settle();
    final owner = container.read(memberSessionProvider.notifier);
    // token-old is rejected while a sign-in stores token-a, before the owner
    // adopts it: the current session is still token-old.
    store.onWriteProfile = () {
      store.onWriteProfile = null;
      unawaited(owner.expireRejectedSession('token-old'));
    };

    await owner.login(email: 'member@example.com', password: 'secret');
    await _settle();

    expect(container.read(memberSessionProvider).value?.accessToken, 'token-a');
    expect(store.accessToken, 'token-a');
    expect(store.memberProfileJson, isNotNull);
  });

  test('sign-out ends the backend session and clears local state', () async {
    final backend = _FakeMemberBackend();
    final store = _MemorySessionStore();
    final container = _container(backend, store);
    await container.read(memberSessionProvider.future);
    await container
        .read(memberSessionProvider.notifier)
        .login(email: 'member@example.com', password: 'secret');

    await container.read(memberSessionProvider.notifier).signOut();

    expect(backend.paths, contains('/member/auth/logout'));
    expect(container.read(memberSessionProvider).value, isNull);
    expect(store.accessToken, isNull);
  });

  group('a stored session that cannot be cleared', () {
    test('still signs the member out and is reported once', () async {
      final backend = _FakeMemberBackend();
      final store = _MemorySessionStore();
      final reporter = LocalAppErrorReporter(logToConsole: false);
      final container = _container(backend, store, reporter: reporter);
      await container.read(memberSessionProvider.future);
      await container
          .read(memberSessionProvider.notifier)
          .login(email: 'member@example.com', password: 'secret');
      store.clearFails = true;

      await container.read(memberSessionProvider.notifier).signOut();

      expect(backend.paths, contains('/member/auth/logout'));
      expect(container.read(memberSessionProvider).value, isNull);
      expect(reporter.recentReports.single.context, contains('sign-out'));
    });

    test(
      'offline does not sign the member back in at the next start',
      () async {
        final backend = _FakeMemberBackend();
        final store = _MemorySessionStore();
        final reporter = LocalAppErrorReporter(logToConsole: false);
        final container = _container(backend, store, reporter: reporter);
        await container.read(memberSessionProvider.future);
        await container
            .read(memberSessionProvider.notifier)
            .login(email: 'member@example.com', password: 'secret');
        backend.offline = true;
        store.clearFails = true;

        await container.read(memberSessionProvider.notifier).signOut();

        expect(container.read(memberSessionProvider).value, isNull);
        expect(reporter.recentReports.single.context, contains('sign-out'));
        // The token is still valid on the backend and still stored.
        expect(store.accessToken, 'token-a');
        expect(backend.validTokens, contains('token-a'));

        backend.offline = false;
        store.clearFails = false;
        final nextStart = _container(backend, store);

        expect(await nextStart.read(memberSessionProvider.future), isNull);
        expect(store.accessToken, isNull);
        expect(store.memberProfileJson, isNull);
        await _settle();
        expect(backend.revoked, ['token-a']);

        // A later sign-in is restored as usual.
        await nextStart
            .read(memberSessionProvider.notifier)
            .login(email: 'member@example.com', password: 'secret');
        expect(
          (await _container(backend, store).read(memberSessionProvider.future))
              ?.accessToken,
          'token-a',
        );
      },
    );

    test('makes the next start a guest without waiting for the '
        'backend', () async {
      final backend = _FakeMemberBackend()..logoutHangs = true;
      final store = _MemorySessionStore()..accessToken = 'token-a';
      await PendingSignOut(() => _preferences).remember();
      final container = _container(backend, store);

      final session = await container
          .read(memberSessionProvider.future)
          .timeout(const Duration(seconds: 1));

      expect(session, isNull);
      expect(store.accessToken, isNull);
      expect(PendingSignOut(() => _preferences).isPending, isFalse);
      // The token is revoked again in the background.
      await _settle();
      expect(backend.paths, ['/member/auth/logout']);
    });

    test('makes the next start a guest when it fails again, and stays '
        'pending', () async {
      final backend = _FakeMemberBackend();
      final store = _MemorySessionStore()
        ..accessToken = 'token-a'
        ..clearFails = true;
      await PendingSignOut(() => _preferences).remember();
      final container = _container(backend, store);

      expect(await container.read(memberSessionProvider.future), isNull);
      expect(container.read(memberSessionProvider).hasError, isFalse);
      expect(PendingSignOut(() => _preferences).isPending, isTrue);
      expect(store.accessToken, 'token-a');
    });

    test('still ends a rejected session, without an uncaught error', () async {
      final backend = _FakeMemberBackend();
      final store = _MemorySessionStore()..accessToken = 'token-a';
      backend.validTokens.add('token-a');
      final reporter = LocalAppErrorReporter(logToConsole: false);
      final container = _container(backend, store, reporter: reporter);
      await container.read(memberSessionProvider.future);
      backend.rejectedTokens.add('token-a');
      store.clearFails = true;

      await expectLater(
        container
            .read(apiClientProvider)
            .getJsonMapWithBearer('/member/groups', 'token-a'),
        throwsA(isA<ApiError>()),
      );
      await _settle();

      expect(container.read(memberSessionProvider).value, isNull);
      expect(reporter.recentReports, hasLength(1));
    });

    test('rejected when restored without a profile is a guest, stays '
        'pending and is reported once', () async {
      // The backend no longer accepts token-a.
      final backend = _FakeMemberBackend();
      final store = _MemorySessionStore()
        ..accessToken = 'token-a'
        ..clearFails = true;
      final reporter = LocalAppErrorReporter(logToConsole: false);
      final container = _container(backend, store, reporter: reporter);

      expect(await container.read(memberSessionProvider.future), isNull);
      await _settle();

      expect(container.read(memberSessionProvider).hasError, isFalse);
      expect(PendingSignOut(() => _preferences).isPending, isTrue);
      expect(store.accessToken, 'token-a');
      expect(reporter.recentReports.map((report) => report.context), [
        'clearing a rejected member session',
      ]);
    });

    test('rejected when checked after a restore from the cache signs out, '
        'stays pending and is reported once', () async {
      final backend = _FakeMemberBackend();
      final store = _MemorySessionStore()
        ..accessToken = 'token-a'
        ..memberProfileJson = jsonEncode(_memberJson)
        ..clearFails = true;
      final reporter = LocalAppErrorReporter(logToConsole: false);
      final container = _container(backend, store, reporter: reporter);

      final restored = await container.read(memberSessionProvider.future);
      expect(restored?.accessToken, 'token-a');
      // The session check answers 401: it clears the session, and so does
      // the owner of rejected tokens.
      await _settle();

      expect(container.read(memberSessionProvider).value, isNull);
      expect(PendingSignOut(() => _preferences).isPending, isTrue);
      expect(reporter.recentReports.map((report) => report.context), [
        'clearing a rejected member session',
      ]);
    });

    test('nor read when the token is rejected makes the next start a '
        'guest', () async {
      final backend = _FakeMemberBackend()..validTokens.add('token-a');
      final store = _MemorySessionStore()
        ..accessToken = 'token-a'
        ..memberProfileJson = jsonEncode(_memberJson);
      final container = _container(backend, store);
      await container.read(memberSessionProvider.future);
      await _settle();
      store.readFails = true;

      await container
          .read(memberSessionProvider.notifier)
          .expireRejectedSession('token-a');
      expect(container.read(memberSessionProvider).value, isNull);

      store.readFails = false;
      final nextStart = _container(backend, store);
      expect(await nextStart.read(memberSessionProvider.future), isNull);
      expect(store.accessToken, isNull);
    });

    test('nor read when an older token is rejected keeps the newer '
        'sign-in', () async {
      final backend = _FakeMemberBackend();
      final store = _MemorySessionStore();
      final container = _container(backend, store);
      await container.read(memberSessionProvider.future);
      await container
          .read(memberSessionProvider.notifier)
          .login(email: 'member@example.com', password: 'secret');
      store.readFails = true;

      await expectLater(
        container.read(memberSessionStorageProvider).clearIfStored('token-old'),
        throwsStateError,
      );

      store.readFails = false;
      final nextStart = _container(backend, store);
      expect(
        (await nextStart.read(memberSessionProvider.future))?.accessToken,
        'token-a',
      );
    });
  });

  test('password reset signs this device out', () async {
    final backend = _FakeMemberBackend();
    final store = _MemorySessionStore()..accessToken = 'token-a';
    backend.validTokens.add('token-a');
    final container = _container(backend, store);
    await container.read(memberSessionProvider.future);

    await container
        .read(memberSessionProvider.notifier)
        .confirmPasswordReset(
          challengeId: 'challenge-1',
          code: '123456',
          password: 'new-secret',
        );

    expect(container.read(memberSessionProvider).value, isNull);
    expect(store.accessToken, isNull);
  });

  test('profile updates replace the current session', () async {
    final backend = _FakeMemberBackend();
    final store = _MemorySessionStore();
    final container = _container(backend, store);
    await container.read(memberSessionProvider.future);
    final session = await container
        .read(memberSessionProvider.notifier)
        .login(email: 'member@example.com', password: 'secret');

    await container.read(memberSessionProvider.notifier).updateProfile(
      session,
      {MemberProfileField.displayName: 'Renamed Member'},
    );

    expect(
      container.read(memberSessionProvider).value?.member.displayName,
      'Renamed Member',
    );
  });
}

ProviderContainer _container(
  _FakeMemberBackend backend,
  _MemorySessionStore store, {
  AppErrorReporter? reporter,
}) {
  final apiClient = ApiClient(config: _config, dio: backend.dio);
  final container = ProviderContainer.test(
    overrides: [
      appConfigProvider.overrideWithValue(_config),
      apiClientProvider.overrideWithValue(apiClient),
      sessionStoreProvider.overrideWithValue(store),
      sharedPreferencesProvider.overrideWithValue(_preferences),
      if (reporter != null)
        appErrorReporterProvider.overrideWithValue(reporter),
    ],
  );
  addTearDown(apiClient.dispose);
  return container;
}

Future<void> _settle() async {
  for (var i = 0; i < 10; i += 1) {
    await Future<void>.delayed(Duration.zero);
  }
}

const _config = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: false,
);

class _FakeMemberBackend {
  _FakeMemberBackend() {
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          paths.add(options.path);
          if (logoutHangs && options.path == '/member/auth/logout') {
            return;
          }
          if (offline) {
            handler.reject(
              DioException.connectionError(
                requestOptions: options,
                reason: 'offline',
              ),
            );
            return;
          }
          final authorization = options.headers['authorization'] as String?;
          final token = authorization?.replaceFirst('Bearer ', '');
          if (options.path == '/member/auth/logout' && token != null) {
            validTokens.remove(token);
            revoked.add(token);
          }
          if (token != null &&
              (rejectedTokens.contains(token) ||
                  (options.path == '/member/auth/me' &&
                      !validTokens.contains(token)))) {
            handler.reject(_unauthorized(options));
            return;
          }
          handler.resolve(
            Response<Object?>(
              requestOptions: options,
              statusCode: 200,
              data: _responseFor(options),
            ),
          );
        },
      ),
    );
  }

  final Dio dio = Dio(BaseOptions(baseUrl: _config.apiBaseUrl));
  final Set<String> rejectedTokens = {};
  final Set<String> validTokens = {};
  final List<String> revoked = [];
  final List<String> paths = [];

  /// No request gets an answer.
  bool offline = false;

  /// A sign-out request never gets an answer, as on a weak network.
  bool logoutHangs = false;

  Map<String, Object?> _responseFor(RequestOptions options) {
    switch (options.path) {
      case '/member/auth/login':
        validTokens.add('token-a');
        return const {
          'data': {'accessToken': 'token-a', 'member': _memberJson},
        };
      case '/member/profile':
        final body = options.data as Map<String, Object?>;
        return {
          'data': {
            'member': {..._memberJson, 'displayName': body['displayName']},
          },
        };
      case '/member/auth/me':
        return const {
          'data': {'member': _memberJson},
        };
      default:
        return const {'data': <String, Object?>{}};
    }
  }

  DioException _unauthorized(RequestOptions options) {
    return DioException.badResponse(
      statusCode: 401,
      requestOptions: options,
      response: Response<Object?>(
        requestOptions: options,
        statusCode: 401,
        data: const {
          'error': {
            'code': 'member_session_invalid',
            'category': 'authentication_required',
            'message': 'Member session has expired.',
          },
        },
      ),
    );
  }
}

class _MemorySessionStore implements SessionStore {
  String? accessToken;
  String? memberProfileJson;

  /// Makes clearing fail, as secure storage can while the device is locked.
  bool clearFails = false;

  /// Makes reading the token fail, as for a locked keychain.
  bool readFails = false;

  /// Runs once a profile is written.
  void Function()? onWriteProfile;

  @override
  Future<String?> readAccessToken() async {
    if (readFails) {
      throw StateError('secure storage is locked');
    }
    return accessToken;
  }

  @override
  Future<void> writeAccessToken(String accessToken) async {
    this.accessToken = accessToken;
  }

  @override
  Future<void> clearAccessToken() async {
    accessToken = null;
  }

  @override
  Future<String?> readMemberProfileJson() async => memberProfileJson;

  @override
  Future<void> writeMemberProfileJson(String profileJson) async {
    memberProfileJson = profileJson;
    onWriteProfile?.call();
  }

  @override
  Future<void> clearMemberProfileJson() async {
    memberProfileJson = null;
  }

  @override
  Future<void> clearSession() async {
    if (clearFails) {
      throw StateError('secure storage is locked');
    }
    accessToken = null;
    memberProfileJson = null;
  }
}

const _memberJson = <String, Object?>{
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
