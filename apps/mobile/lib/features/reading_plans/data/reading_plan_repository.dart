import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_client.dart';
import '../../../core/api/list_pages.dart';
import '../../../core/config/app_config.dart';
import '../domain/reading_plan.dart';
import 'dto/reading_plan_assignment_dto.dart';
import 'dto/reading_plan_dto.dart';
import 'dto/reading_plan_envelope.dart';
import 'dto/reading_plan_json_reader.dart';
import 'mock_reading_plan_repository.dart';
import 'reading_plan_repository_contract.dart';

export 'reading_plan_repository_contract.dart';

final readingPlanRepositoryProvider = Provider<ReadingPlanRepository>((ref) {
  final config = ref.watch(appConfigProvider);
  if (config.useMockRemoteData) {
    return MockReadingPlanRepository();
  }
  return ApiReadingPlanRepository(apiClient: ref.watch(apiClientProvider));
});

class ApiReadingPlanRepository implements ReadingPlanRepository {
  const ApiReadingPlanRepository({required this.apiClient});

  final ApiClient apiClient;

  @override
  Future<List<ReadingPlan>> listPublishedPlans(
    ReadingPlanIdentity identity,
  ) async {
    return readEveryListPage(
      fetchPage: (cursor) => apiClient.getJsonMapWithIdentity(
        _pathWithQuery('/reading-plans', {
          'limit': '$everyListPageSize',
          'status': readingPlanStatusWire.wireName(ReadingPlanStatus.published),
          'cursor': cursor,
        }),
        accessToken: identity.accessToken,
        externalUserId: identity.externalUserId,
      ),
      readItems: (response) => readingPlanEnvelopeItems(response)
          .map(ReadingPlanDto.fromJson)
          .map((dto) => dto.toDomain())
          .toList(growable: false),
      idOf: (plan) => plan.id,
    );
  }

  @override
  Future<List<ReadingPlanDay>> listPlanDays(
    String planId,
    ReadingPlanIdentity identity,
  ) async {
    final response = await apiClient.getJsonMapWithIdentity(
      '/reading-plans/$planId/days',
      accessToken: identity.accessToken,
      externalUserId: identity.externalUserId,
    );
    return readingPlanEnvelopeItems(response)
        .map(ReadingPlanDayDto.fromJson)
        .map((dto) {
          return dto.toDomain();
        })
        .toList();
  }

  @override
  Future<ReadingPlanAssignment> selfAssign(
    String planId,
    ReadingPlanIdentity identity,
  ) async {
    final response = await apiClient.postJsonMapWithIdentity(
      '/reading-plans/$planId/assignments',
      const {},
      accessToken: identity.accessToken,
      externalUserId: identity.externalUserId,
    );
    return ReadingPlanAssignmentDto.fromJson(readingPlanEnvelopeData(response))
        .toDomain();
  }

  @override
  Future<ReadingPlanAssignmentPage> listMyAssignments(
    ReadingPlanIdentity identity, {
    ReadingPlanAssignmentScope scope = ReadingPlanAssignmentScope.all,
    int limit = 20,
    String? cursor,
  }) async {
    final response = await apiClient.getJsonMapWithIdentity(
      _pathWithQuery('/me/reading-plans', {
        'scope': readingPlanAssignmentScopeWire.wireName(scope),
        'limit': '$limit',
        'cursor': cursor,
      }),
      accessToken: identity.accessToken,
      externalUserId: identity.externalUserId,
    );
    final page = readingPlanEnvelopeData(response);
    return ReadingPlanAssignmentPage(
      items: readingPlanObjectList(page, 'items')
          .map(ReadingPlanAssignmentDto.fromJson)
          .map((dto) => dto.toDomain())
          .toList(),
      nextCursor: readingPlanNullableString(page, 'nextCursor'),
    );
  }

  @override
  Future<ReadingPlanAssignmentDetail> getAssignmentDetail(
    String assignmentId,
    ReadingPlanIdentity identity,
  ) async {
    final response = await apiClient.getJsonMapWithIdentity(
      '/me/reading-plans/$assignmentId',
      accessToken: identity.accessToken,
      externalUserId: identity.externalUserId,
    );
    final detail = readingPlanEnvelopeData(response);
    return ReadingPlanAssignmentDetail(
      assignment: ReadingPlanAssignmentDto.fromJson(
        readingPlanObject(detail, 'assignment'),
      ).toDomain(),
      days: readingPlanObjectList(
        detail,
        'days',
      ).map(ReadingPlanDayDto.fromJson).map((dto) => dto.toDomain()).toList(),
      canRestart: readingPlanBool(detail, 'canRestart'),
    );
  }

  @override
  Future<ReadingPlanAssignment> updateAssignmentStatus({
    required String assignmentId,
    required ReadingPlanAssignmentStatus status,
    required ReadingPlanIdentity identity,
  }) async {
    final response = await apiClient.patchJsonMapWithIdentity(
      '/reading-plans/assignments/$assignmentId/status',
      {'status': readingPlanAssignmentStatusWire.wireName(status)},
      accessToken: identity.accessToken,
      externalUserId: identity.externalUserId,
    );
    return ReadingPlanAssignmentDto.fromJson(readingPlanEnvelopeData(response))
        .toDomain();
  }

  @override
  Future<ReadingPlanDayProgress> updateDayProgress({
    required String assignmentId,
    required String dayId,
    required ReadingPlanDayProgressStatus status,
    required ReadingPlanIdentity identity,
    String note = '',
  }) async {
    final response = await apiClient.patchJsonMapWithIdentity(
      '/reading-plans/assignments/$assignmentId/days/$dayId',
      {
        'status': readingPlanDayProgressStatusWire.wireName(status),
        'note': note,
      },
      accessToken: identity.accessToken,
      externalUserId: identity.externalUserId,
    );
    return ReadingPlanDayProgressDto.fromJson(readingPlanEnvelopeData(response))
        .toDomain();
  }
}

String _pathWithQuery(String path, Map<String, String?> query) {
  final cleanQuery = Map.fromEntries(
    query.entries.where((entry) => entry.value != null),
  );
  if (cleanQuery.isEmpty) {
    return path;
  }
  return '$path?${Uri(queryParameters: cleanQuery).query}';
}
