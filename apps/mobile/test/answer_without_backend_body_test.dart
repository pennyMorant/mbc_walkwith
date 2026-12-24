import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client_support.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/database/app_database.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/features/sermons/data/cached_sermons_repository.dart';
import 'package:mbc_walkwith/features/sermons/data/dto/sermon_discovery_facets_dto.dart';
import 'package:mbc_walkwith/features/sermons/data/dto/sermon_dto.dart';
import 'package:mbc_walkwith/features/sermons/data/local/sermons_local_data_source.dart';
import 'package:mbc_walkwith/features/sermons/data/remote/sermons_remote_data_source.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_list_request.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_checkin_queue.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_repository_contract.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'test_database.dart';

/// A proxy, firewall or captive portal page, or the backend's
/// `route_not_found` during a deploy, is not the backend saying a resource
/// is gone: local data the App would drop for a real miss stays.
void main() {
  final answers = <String, ApiError>{
    'a proxy 404 page': _answer(404, '<html>Not Found</html>'),
    'a firewall 403 page': _answer(403, '<html>Request blocked</html>'),
    'a gateway 400 JSON body': _answer(400, const {'message': 'Bad Request'}),
    'route_not_found': _answer(404, const {
      'error': {
        'code': 'route_not_found',
        'category': 'not_found',
        'message': 'Endpoint not found.',
      },
    }),
  };

  for (final MapEntry(key: name, value: error) in answers.entries) {
    test('$name keeps the queued reading plan check-in', () async {
      SharedPreferences.setMockInitialValues({});
      final queue = ReadingPlanCheckinQueue(
        preferences: await SharedPreferences.getInstance(),
        errorReporter: LocalAppErrorReporter(logToConsole: false),
      );
      addTearDown(queue.dispose);
      await queue.enqueue(accountKey: 'guest', assignmentId: 'a1', dayId: 'd1');

      final result = await queue.flush(
        accountKey: 'guest',
        repository: _FailingReadingPlanRepository(error),
        identity: const ReadingPlanIdentity(
          session: null,
          externalUserId: 'u1',
        ),
      );

      expect(result.rejected, isEmpty);
      expect(queue.pendingEntries(), hasLength(1));
    });

    test('$name keeps the cached sermon', () async {
      final database = AppDatabase(openTestDatabaseConnection());
      addTearDown(database.close);
      final localDataSource = SermonsLocalDataSource(database: database);
      await localDataSource.cacheSermons([_cachedSermon]);
      final repository = CachedSermonsRepository(
        remoteDataSource: _FailingSermonsRemoteDataSource(error),
        localDataSource: localDataSource,
      );

      final sermon = await repository.getSermonById('cached-sermon');

      expect(sermon?.id, 'cached-sermon');
      expect(await localDataSource.fetchSermonById('cached-sermon'), isNotNull);
    });
  }
}

ApiError _answer(int statusCode, Object data) {
  final request = RequestOptions(path: '/v1/anything');
  return apiErrorFromDioException(
    DioException.badResponse(
      statusCode: statusCode,
      requestOptions: request,
      response: Response(
        requestOptions: request,
        statusCode: statusCode,
        data: data,
      ),
    ),
  );
}

class _FailingReadingPlanRepository implements ReadingPlanRepository {
  _FailingReadingPlanRepository(this.error);

  final ApiError error;

  @override
  Future<ReadingPlanDayProgress> updateDayProgress({
    required String assignmentId,
    required String dayId,
    required ReadingPlanDayProgressStatus status,
    required ReadingPlanIdentity identity,
    String note = '',
  }) async => throw error;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _FailingSermonsRemoteDataSource implements SermonsRemoteDataSource {
  _FailingSermonsRemoteDataSource(this.error);

  final ApiError error;

  @override
  Future<SermonDto?> fetchSermonById(String sermonId) async => throw error;

  @override
  Future<List<SermonDto>> fetchSermons({
    SermonListRequest request = const SermonListRequest(),
  }) async => throw error;

  @override
  Future<SermonDiscoveryFacetsDto> fetchDiscoveryFacets() async => throw error;

  @override
  Future<List<SermonDto>> fetchRecommendedSermons({
    required String bookId,
    required int chapter,
    String? verseId,
    int limit = 3,
  }) async => throw error;
}

const _cachedSermon = SermonDto(
  id: 'cached-sermon',
  title: 'Cached Sermon',
  speaker: 'Pastor Cache',
  date: '2026-05-24',
  series: 'Romans',
  topics: ['Hope'],
  primaryReference: 'Romans 8:28',
  durationSeconds: 2400,
  summary: 'A cached sermon for offline reading.',
  outline: [],
  references: [],
);
