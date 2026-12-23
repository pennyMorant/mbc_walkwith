import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/storage/session_store.dart';
import 'package:mbc_walkwith/features/member_auth/data/member_session_repository.dart';

void main() {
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

    await container
        .read(memberSessionProvider.notifier)
        .updateProfile(session, displayName: 'Renamed Member');

    expect(
      container.read(memberSessionProvider).value?.member.displayName,
      'Renamed Member',
    );
  });
}

ProviderContainer _container(
  _FakeMemberBackend backend,
  _MemorySessionStore store,
) {
  final apiClient = ApiClient(config: _config, dio: backend.dio);
  final container = ProviderContainer.test(
    overrides: [
      appConfigProvider.overrideWithValue(_config),
      apiClientProvider.overrideWithValue(apiClient),
      sessionStoreProvider.overrideWithValue(store),
    ],
  );
  addTearDown(apiClient.dispose);
  return container;
}

Future<void> _settle() async {
  for (var i = 0; i < 5; i += 1) {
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
          final authorization = options.headers['authorization'] as String?;
          final token = authorization?.replaceFirst('Bearer ', '');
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
  final List<String> paths = [];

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

  @override
  Future<String?> readAccessToken() async => accessToken;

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
  }

  @override
  Future<void> clearMemberProfileJson() async {
    memberProfileJson = null;
  }

  @override
  Future<void> clearSession() async {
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
};
