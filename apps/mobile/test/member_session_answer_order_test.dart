import 'dart:async';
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
/// answered during a sign-out never stores the signed-out member again, and
/// an answer older than one already applied never reverts it.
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

  String? storedName(FakeSessionStore store) =>
      (jsonDecode(store.memberProfileJson!) as Map)['displayName'] as String?;

  test('a slow startup check does not revert a profile saved '
      'meanwhile', () async {
    final backend = _Backend()
      ..meGate = Completer<void>()
      ..meMember = {...memberJson, 'displayName': 'Read before the save'};
    final store = FakeSessionStore()
      ..accessToken = 'token-a'
      ..memberProfileJson = jsonEncode(memberJson);
    final container = containerFor(backend, store);
    final session = (await container.read(memberSessionProvider.future))!;

    await container.read(memberSessionProvider.notifier).updateProfile(
      session,
      {MemberProfileField.displayName: 'Renamed'},
    );
    backend.meGate!.complete();
    await _settle();

    expect(backend.paths, contains('/member/auth/me'));
    final current = container.read(memberSessionProvider).value;
    expect(current?.member.displayName, 'Renamed');
    expect(storedName(store), 'Renamed');
  });

  test('a startup check answered first is adopted and stored', () async {
    final backend = _Backend()
      ..meMember = {...memberJson, 'displayName': 'Renamed elsewhere'};
    final store = FakeSessionStore()
      ..accessToken = 'token-a'
      ..memberProfileJson = jsonEncode(memberJson);
    final container = containerFor(backend, store);

    await container.read(memberSessionProvider.future);
    await _settle();

    final current = container.read(memberSessionProvider).value;
    expect(current?.member.displayName, 'Renamed elsewhere');
    expect(storedName(store), 'Renamed elsewhere');
  });

  test('a save answered after a later save is not applied', () async {
    final backend = _Backend();
    final store = FakeSessionStore()
      ..accessToken = 'token-a'
      ..memberProfileJson = jsonEncode(memberJson);
    final container = containerFor(backend, store);
    final session = (await container.read(memberSessionProvider.future))!;
    await _settle();
    final owner = container.read(memberSessionProvider.notifier);
    final first = Completer<void>();
    final second = Completer<void>();
    backend.profileGates.addAll([first, second]);

    final firstSave = owner.updateProfile(session, {
      MemberProfileField.displayName: 'First',
    });
    final secondSave = owner.updateProfile(session, {
      MemberProfileField.displayName: 'Second',
    });
    await _settle();
    second.complete();
    await secondSave;
    first.complete();
    await firstSave;
    await _settle();

    final current = container.read(memberSessionProvider).value;
    expect(current?.member.displayName, 'Second');
    expect(storedName(store), 'Second');
  });
}

Future<void> _settle() => Future<void>.delayed(const Duration(milliseconds: 5));

/// A backend that answers a profile save with the profile it saved, and
/// the session check with [meMember].
class _Backend {
  _Backend() {
    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          paths.add(options.path);
          final Map<String, Object?> member;
          switch (options.path) {
            case '/member/auth/me':
              await meGate?.future;
              member = meMember;
            case '/member/profile':
              final gate = profileGates.isEmpty
                  ? null
                  : profileGates.removeAt(0);
              await gate?.future;
              member = {...memberJson, ...options.data as Map<String, Object?>};
            default:
              member = memberJson;
          }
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

  /// Holds the session check's answer, the profile it reads.
  Completer<void>? meGate;
  Map<String, Object?> meMember = memberJson;

  /// Each profile save waits for the next gate, in the order sent.
  final List<Completer<void>> profileGates = [];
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
