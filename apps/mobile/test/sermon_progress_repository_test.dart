import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/database/app_database.dart';
import 'package:mbc_walkwith/features/sermons/data/local/sermons_local_data_source.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_models.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_repository.dart';
import 'package:shared_preferences/shared_preferences.dart';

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

    final progress = await repository.fetchRemoteProgress('sermon-1');

    expect(progress?.position, const Duration(minutes: 7));
    expect(progress?.completed, isFalse);
    expect(dio.requests.single.method, 'GET');
    expect(dio.requests.single.headers['authorization'], 'Bearer test-token');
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
    externalUserId: 'ext_test_sermon_progress',
    accessToken: 'test-token',
  );
}

const _testAppConfig = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: true,
);
