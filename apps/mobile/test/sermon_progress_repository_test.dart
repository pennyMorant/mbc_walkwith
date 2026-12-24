import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/database/app_database.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/sermons/application/recent_played_sermon_provider.dart';
import 'package:mbc_walkwith/features/sermons/data/local/sermons_local_data_source.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_models.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_repository.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';
import 'test_database.dart';

void main() {
  test('playback positions stay with the account that saved them', () async {
    var account = 'member:a';
    final (repository, database) = await _mockRepository(
      accountKey: () async => account,
    );
    addTearDown(database.close);
    await repository.savePosition(
      sermonId: 'sermon-1',
      position: const Duration(minutes: 10),
    );

    account = 'member:b';
    expect(await repository.savedPosition('sermon-1'), Duration.zero);
    account = 'guest';
    expect(await repository.savedPosition('sermon-1'), Duration.zero);

    account = 'member:a';
    expect(
      await repository.savedPosition('sermon-1'),
      const Duration(minutes: 10),
    );
  });

  test('the recently played sermon is kept per account', () async {
    var account = 'member:a';
    final (repository, database) = await _mockRepository(
      accountKey: () async => account,
    );
    addTearDown(database.close);
    await repository.saveRecentPlayedSermonId('sermon-1');

    expect(repository.recentPlayedSermonId('member:a'), 'sermon-1');
    expect(repository.recentPlayedSermonId('member:b'), isNull);
    expect(repository.recentPlayedSermonId('guest'), isNull);

    account = 'guest';
    await repository.saveRecentPlayedSermonId('sermon-2');
    expect(repository.recentPlayedSermonId('guest'), 'sermon-2');
    expect(repository.recentPlayedSermonId('member:a'), 'sermon-1');
  });

  test('the recent sermon shown follows the signed-in account', () async {
    final (repository, database) = await _mockRepository(
      accountKey: () async => 'member:member-1',
    );
    addTearDown(database.close);
    await repository.saveRecentPlayedSermonId('sermon-1');
    MemberSession? session = _memberSession;
    final container = ProviderContainer.test(
      overrides: [
        memberSessionOverrideWith(() => session),
        sermonProgressRepositoryProvider.overrideWithValue(repository),
      ],
    );
    container.listen(recentPlayedSermonIdProvider, (_, _) {});
    await container.read(localAccountKeyProvider.future);
    expect(container.read(recentPlayedSermonIdProvider), 'sermon-1');

    session = null;
    container.invalidate(memberSessionProvider);
    await container.read(memberSessionProvider.future);
    for (var turn = 0; turn < 20; turn += 1) {
      if (container.read(localAccountKeyProvider).value == 'guest') break;
      await Future<void>.delayed(Duration.zero);
    }
    expect(container.read(localAccountKeyProvider).value, 'guest');
    expect(container.read(recentPlayedSermonIdProvider), isNull);
  });

  test(
    'no recent sermon is shown while a sign-out loads the account',
    () async {
      var account = 'member:member-1';
      final (repository, database) = await _mockRepository(
        accountKey: () async => account,
      );
      addTearDown(database.close);
      await repository.saveRecentPlayedSermonId('member-sermon');
      account = 'guest';
      await repository.saveRecentPlayedSermonId('guest-sermon');
      FutureOr<MemberSession?> session = _memberSession;
      final container = ProviderContainer.test(
        overrides: [
          memberSessionOverrideWith(() => session),
          sermonProgressRepositoryProvider.overrideWithValue(repository),
        ],
      );
      container.listen(recentPlayedSermonIdProvider, (_, _) {});
      await container.read(localAccountKeyProvider.future);
      expect(container.read(recentPlayedSermonIdProvider), 'member-sermon');

      final signingOut = Completer<MemberSession?>();
      session = signingOut.future;
      container.invalidate(memberSessionProvider);
      container.invalidate(localAccountKeyProvider);
      await Future<void>.delayed(Duration.zero);
      // The account key is reloading and still holds the member's key.
      expect(container.read(localAccountKeyProvider).value, 'member:member-1');
      expect(container.read(recentPlayedSermonIdProvider), isNull);

      signingOut.complete(null);
      await container.read(localAccountKeyProvider.future);
      expect(container.read(recentPlayedSermonIdProvider), 'guest-sermon');
    },
  );

  test('calculates saved sermon progress from stored position', () async {
    final (repository, database) = await _mockRepository();
    addTearDown(database.close);

    await repository.savePosition(
      sermonId: 'sermon-1',
      position: const Duration(minutes: 10),
    );

    expect(
      await repository.savedProgress(
        sermonId: 'sermon-1',
        duration: const Duration(minutes: 40),
      ),
      0.25,
    );
  });

  test('saves and restores sermon playback speed preference', () async {
    final (repository, database) = await _mockRepository();
    addTearDown(database.close);

    expect(repository.savedSpeed(), 1);

    await repository.saveSpeed(1.5);
    expect(repository.savedSpeed(), 1.5);

    await repository.saveSpeed(1.7);
    expect(repository.savedSpeed(), 1);
  });

  test('skips remote sermon progress reporting in mock mode', () async {
    final dio = _RecordingDio();
    final (repository, database) = await _mockRepository(dio: dio);
    addTearDown(database.close);

    await repository.reportProgress(
      sermonId: 'sermon-1',
      position: const Duration(minutes: 3, seconds: 20),
      completed: false,
      forAccount: 'guest',
    );

    expect(dio.requests, isEmpty);
  });

  test('reports sermon playback progress to the backend', () async {
    final dio = _RecordingDio();
    final (repository, database) = await _remoteRepository(dio);
    addTearDown(database.close);

    await repository.reportProgress(
      sermonId: 'church/recorded sermon',
      position: const Duration(minutes: 7),
      completed: false,
      forAccount: 'member:test',
    );

    expect(dio.requests, hasLength(1));
    expect(
      dio.requests.single.path,
      '/sermons/church%2Frecorded%20sermon/progress',
    );
    expect(dio.requests.single.data, {
      'positionSeconds': 420,
      'completed': false,
    });
    expect(dio.requests.single.headers['authorization'], 'Bearer test-token');
    expect(
      dio.requests.single.headers['x-external-user-id'],
      'ext_test_sermon_progress',
    );
  });

  test('loads remote sermon playback progress with identity', () async {
    final dio = _RecordingDio();
    final (repository, database) = await _remoteRepository(dio);
    addTearDown(database.close);

    final progress = await repository.fetchRemoteProgress(
      'sermon-1',
      forAccount: 'member:test',
    );

    expect(progress?.position, const Duration(minutes: 7));
    expect(progress?.completed, isFalse);
    expect(dio.requests.single.method, 'GET');
    expect(dio.requests.single.headers['authorization'], 'Bearer test-token');
  });

  test('progress of an account that left is neither sent nor fetched with '
      'the next account', () async {
    final dio = _RecordingDio();
    final (repository, database) = await _remoteRepository(dio);
    addTearDown(database.close);

    await repository.reportProgress(
      sermonId: 'sermon-1',
      position: const Duration(minutes: 7),
      completed: false,
      forAccount: 'member:previous',
    );
    final progress = await repository.fetchRemoteProgress(
      'sermon-1',
      forAccount: 'member:previous',
    );

    expect(progress, isNull);
    expect(dio.requests, isEmpty);
  });
}

Future<(SermonProgressRepository, AppDatabase)> _mockRepository({
  _RecordingDio? dio,
  Future<String> Function()? accountKey,
}) async {
  SharedPreferences.setMockInitialValues({});
  final prefs = await SharedPreferences.getInstance();
  final database = AppDatabase(openTestDatabaseConnection());
  final repository = SermonProgressRepository(
    apiClient: ApiClient(config: _testAppConfig, dio: dio?.instance),
    localDataSource: SermonsLocalDataSource(database: database),
    sharedPreferences: prefs,
    useMockRemoteData: true,
    accountKey: accountKey ?? () async => 'guest',
    identity: _testProgressIdentity,
  );
  return (repository, database);
}

Future<(SermonProgressRepository, AppDatabase)> _remoteRepository(
  _RecordingDio dio,
) async {
  SharedPreferences.setMockInitialValues({});
  final prefs = await SharedPreferences.getInstance();
  final database = AppDatabase(openTestDatabaseConnection());
  final repository = SermonProgressRepository(
    apiClient: ApiClient(
      config: const AppConfig(
        apiBaseUrl: 'http://localhost:3020/v1',
        useMockRemoteData: false,
      ),
      dio: dio.instance,
    ),
    localDataSource: SermonsLocalDataSource(database: database),
    sharedPreferences: prefs,
    useMockRemoteData: false,
    accountKey: () async => 'guest',
    identity: _testProgressIdentity,
  );
  return (repository, database);
}

class _RecordingDio {
  _RecordingDio() {
    instance.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          requests.add(
            _RecordedRequest(
              method: options.method,
              path: options.path,
              data: options.data,
              headers: Map<String, Object?>.from(options.headers),
            ),
          );
          handler.resolve(
            Response<Object?>(
              requestOptions: options,
              statusCode: 200,
              data: {
                'data': {
                  'sermonId': options.method == 'POST'
                      ? 'church/recorded sermon'
                      : 'sermon-1',
                  'positionSeconds': 420,
                  'completed': false,
                  'completedAt': null,
                  'updatedAt': '2026-07-12T18:00:00.000Z',
                },
                'meta': <String, Object?>{},
              },
            ),
          );
        },
      ),
    );
  }

  final Dio instance = Dio(BaseOptions(baseUrl: _testAppConfig.apiBaseUrl));
  final List<_RecordedRequest> requests = [];
}

class _RecordedRequest {
  const _RecordedRequest({
    required this.method,
    required this.path,
    required this.data,
    required this.headers,
  });

  final String method;
  final String path;
  final Object? data;
  final Map<String, Object?> headers;
}

Future<SermonProgressIdentity> _testProgressIdentity() async {
  return const SermonProgressIdentity(
    accountKey: 'member:test',
    externalUserId: 'ext_test_sermon_progress',
    accessToken: 'test-token',
  );
}

const _testAppConfig = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: true,
);

const _memberSession = MemberSession(
  accessToken: 'token-1',
  member: MemberProfile(
    id: 'member-1',
    email: 'one@example.com',
    displayName: 'One',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);
