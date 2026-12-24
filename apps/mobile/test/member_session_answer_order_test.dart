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
/// an answer older than the profile shown never reverts it, whatever order
/// the backend committed or answered the saves in.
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

  for (final languageCommitsFirst in [false, true]) {
    for (final languageAnswersFirst in [false, true]) {
      final commits = languageCommitsFirst ? 'language' : 'profile';
      final answers = languageAnswersFirst ? 'language' : 'profile';
      test('a profile and a language save the backend commits $commits '
          'first and answers $answers first end with both', () async {
        final backend = _Backend();
        final store = FakeSessionStore()
          ..accessToken = 'token-a'
          ..memberProfileJson = jsonEncode(memberJson);
        final container = containerFor(backend, store);
        final session = (await container.read(memberSessionProvider.future))!;
        await _settle();
        final owner = container.read(memberSessionProvider.notifier);
        final profile = _SaveGates();
        final language = _SaveGates();
        backend.profileSaves.addAll([profile, language]);

        final saves = Future.wait([
          owner.updateProfile(session, {
            MemberProfileField.displayName: 'Renamed',
          }),
          owner.updateAppLocale(session, 'zh-Hans'),
        ]);
        await _settle();
        final commitOrder = languageCommitsFirst
            ? [language, profile]
            : [profile, language];
        for (final save in commitOrder) {
          save.commit.complete();
          await _settle();
        }
        final answerOrder = languageAnswersFirst
            ? [language, profile]
            : [profile, language];
        for (final save in answerOrder) {
          save.answer.complete();
          await _settle();
        }
        await saves;
        await _settle();

        // The save committed last answers with both changes.
        final member = container.read(memberSessionProvider).value?.member;
        expect(member?.displayName, 'Renamed');
        expect(member?.appLocale, 'zh-Hans');
        expect(storedName(store), 'Renamed');
        expect(jsonDecode(store.memberProfileJson!)['appLocale'], 'zh-Hans');
      });
    }
  }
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
              final gates = profileSaves.isEmpty
                  ? null
                  : profileSaves.removeAt(0);
              await gates?.commit.future;
              saved = member = {
                ...saved,
                ...options.data as Map<String, Object?>,
                'updatedAt': DateTime.utc(
                  2026,
                  6,
                ).add(Duration(seconds: ++_saves)).toIso8601String(),
              };
              await gates?.answer.future;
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

  /// The member the backend holds: each profile save merges into it and
  /// moves `updatedAt` forward, as the member repository does.
  Map<String, Object?> saved = memberJson;
  int _saves = 0;

  /// Each profile save takes the next gates, in the order sent: it commits
  /// once `commit` completes and answers once `answer` does.
  final List<_SaveGates> profileSaves = [];
}

class _SaveGates {
  final commit = Completer<void>();
  final answer = Completer<void>();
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
