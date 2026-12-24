import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/session_store.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_repository_fakes.dart';

/// Answers that arrive while the session changes: a profile or language save
/// answered during a sign-out never stores the signed-out member again.
void main() {
  late SharedPreferences preferences;
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    preferences = await SharedPreferences.getInstance();
  });

  /// A container restoring [store]'s session against [backend].
  ProviderContainer containerFor(_Backend backend, SessionStore store) {
    final apiClient = ApiClient(config: normalConfig, dio: backend.dio);
    addTearDown(apiClient.dispose);
    return ProviderContainer.test(
      overrides: [
        appConfigProvider.overrideWithValue(normalConfig),
        apiClientProvider.overrideWithValue(apiClient),
        sessionStoreProvider.overrideWithValue(store),
        sharedPreferencesProvider.overrideWithValue(preferences),
      ],
    );
  }

  for (final (name, save) in [
    (
      'profile',
      (MemberSessionNotifier owner, MemberSession session) => owner
          .updateProfile(session, {MemberProfileField.displayName: 'Renamed'}),
    ),
    (
      'language',
      (MemberSessionNotifier owner, MemberSession session) =>
          owner.updateAppLocale(session, 'zh-Hans'),
    ),
  ]) {
    test('a $name save answered during a sign-out keeps the member '
        'signed out', () async {
      final backend = _Backend();
      final store = _SlowReadStore()
        ..accessToken = 'token-a'
        ..memberProfileJson = jsonEncode(memberJson);
      final container = containerFor(backend, store);
      final session = (await container.read(memberSessionProvider.future))!;
      await _settle();
      final owner = container.read(memberSessionProvider.notifier);
      Future<void>? signOut;
      // The member signs out while the answer's token check reads storage.
      store.duringNextRead = () => signOut = owner.signOut();

      await save(owner, session);
      await signOut;
      await _settle();

      expect(backend.paths, contains('/member/auth/logout'));
      expect(container.read(memberSessionProvider).value, isNull);
      expect(store.accessToken, isNull);
      expect(store.memberProfileJson, isNull);
    });
  }
}

Future<void> _settle() => Future<void>.delayed(const Duration(milliseconds: 5));

/// A backend that answers a profile save with the profile it saved.
class _Backend {
  _Backend() {
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          paths.add(options.path);
          final member = switch (options.path) {
            '/member/profile' => {
              ...memberJson,
              ...options.data as Map<String, Object?>,
            },
            _ => memberJson,
          };
          handler.resolve(
            Response<Object?>(
              requestOptions: options,
              statusCode: 200,
              data: {
                'data': {'member': member},
              },
            ),
          );
        },
      ),
    );
  }

  final Dio dio = Dio(BaseOptions(baseUrl: normalConfig.apiBaseUrl));
  final List<String> paths = [];
}

/// Secure storage whose next token read is slow enough for
/// [duringNextRead] to run meanwhile, and returns what it read first.
class _SlowReadStore extends FakeSessionStore {
  void Function()? duringNextRead;

  @override
  Future<String?> readAccessToken() async {
    final token = accessToken;
    final during = duringNextRead;
    if (during != null) {
      duringNextRead = null;
      during();
      await Future<void>.delayed(const Duration(milliseconds: 20));
    }
    return token;
  }
}
