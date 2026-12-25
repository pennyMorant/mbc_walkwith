import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/discipleship/data/discipleship_repository.dart';
import 'package:mbc_walkwith/features/discipleship/data/dto/discipleship_assignment_dto.dart';
import 'package:mbc_walkwith/features/discipleship/domain/discipleship_assignment.dart';

void main() {
  test('fetches member discipleship assignments with progress', () async {
    final dio = _DiscipleshipDio();
    final repository = ApiDiscipleshipRepository(
      apiClient: ApiClient(config: _testAppConfig, dio: dio.instance),
    );

    final assignments = await repository.listMyAssignments(_memberSession);

    expect(assignments, hasLength(1));
    expect(assignments.single.journeyId, 'journey_1');
    expect(assignments.single.journeyTitle, 'New Believer Path');
    expect(assignments.single.taskTotalCount, 2);
    expect(assignments.single.completedTaskCount, 1);
    expect(assignments.single.status, DiscipleshipAssignmentStatus.inProgress);
    expect(assignments.single.progress.map((item) => item.status), [
      DiscipleshipTaskStatus.completed,
      DiscipleshipTaskStatus.available,
    ]);
    expect(dio.requests.single.path, '/me/discipleship?limit=100');
    expect(dio.requests.single.authorization, 'Bearer member-token');
  });

  test('maps every assignment and task status in the contract', () {
    const assignmentStatuses = {
      'not_started': DiscipleshipAssignmentStatus.notStarted,
      'in_progress': DiscipleshipAssignmentStatus.inProgress,
      'blocked': DiscipleshipAssignmentStatus.blocked,
      'completed': DiscipleshipAssignmentStatus.completed,
      'paused': DiscipleshipAssignmentStatus.paused,
      'cancelled': DiscipleshipAssignmentStatus.cancelled,
    };
    const taskStatuses = {
      'locked': DiscipleshipTaskStatus.locked,
      'available': DiscipleshipTaskStatus.available,
      'in_progress': DiscipleshipTaskStatus.inProgress,
      'skipped': DiscipleshipTaskStatus.skipped,
      'needs_review': DiscipleshipTaskStatus.needsReview,
    };
    for (final entry in assignmentStatuses.entries) {
      final assignment = DiscipleshipAssignmentDto.fromJson({
        ..._assignmentJson,
        'status': entry.key,
      }).toDomain();
      expect(assignment.status, entry.value);
    }
    for (final entry in taskStatuses.entries) {
      final assignment = DiscipleshipAssignmentDto.fromJson(
        _withSecondTaskStatus(entry.key),
      ).toDomain();
      expect(assignment.progress.last.status, entry.value);
    }
  });

  test('rejects statuses outside the contract', () {
    for (final status in ['requires_review', 'IN_PROGRESS', '', null]) {
      expect(
        () => DiscipleshipAssignmentDto.fromJson({
          ..._assignmentJson,
          'status': status,
        }),
        throwsFormatException,
        reason: '$status',
      );
    }
    expect(
      () => DiscipleshipAssignmentDto.fromJson(_withSecondTaskStatus('done')),
      throwsFormatException,
    );
  });

  test('counts completed tasks by typed task status', () {
    expect(
      () => DiscipleshipAssignmentDto.fromJson(
        _withSecondTaskStatus('completed'),
      ),
      throwsFormatException,
    );
    final consistent = DiscipleshipAssignmentDto.fromJson({
      ..._withSecondTaskStatus('completed'),
      'completedTaskCount': 2,
    }).toDomain();
    expect(consistent.completedTaskCount, 2);
  });

  test('rejects malformed assignments instead of applying fallbacks', () {
    expect(
      () => DiscipleshipAssignmentDto.fromJson(const {
        'id': 'assignment_1',
        'journeyId': 'journey_1',
        'assigneeName': '',
        'status': 'in_progress',
        'startedAt': null,
        'completedAt': null,
        'taskTotalCount': 1,
        'completedTaskCount': 0,
        'progress': [
          {
            'id': 'progress_1',
            'assignmentId': 'another_assignment',
            'taskId': 'task_1',
            'status': 'available',
            'completedAt': null,
            'updatedAt': '2026-06-02T00:00:00.000Z',
          },
        ],
        'createdAt': '2026-06-01T00:00:00.000Z',
        'updatedAt': '2026-06-02T00:00:00.000Z',
      }),
      throwsA(isA<FormatException>()),
    );
  });
}

Map<String, Object?> _withSecondTaskStatus(String status) {
  final progress = _assignmentJson['progress']! as List<Object?>;
  return {
    ..._assignmentJson,
    'progress': [
      progress.first,
      {...progress.last! as Map<String, Object?>, 'status': status},
    ],
  };
}

class _DiscipleshipDio {
  _DiscipleshipDio() {
    instance.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) {
          requests.add(
            _RecordedDiscipleshipRequest(
              path: options.path,
              authorization: options.headers['authorization'] as String?,
            ),
          );
          handler.resolve(
            Response<Object?>(
              requestOptions: options,
              statusCode: 200,
              data: const {
                'data': {
                  'items': [_assignmentJson],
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
  final List<_RecordedDiscipleshipRequest> requests = [];
}

class _RecordedDiscipleshipRequest {
  const _RecordedDiscipleshipRequest({
    required this.path,
    required this.authorization,
  });

  final String path;
  final String? authorization;
}

const _assignmentJson = {
  'id': 'assignment_1',
  'journeyId': 'journey_1',
  'journeyTitle': 'New Believer Path',
  'assigneeName': 'Pastoral Team',
  'status': 'in_progress',
  'startedAt': '2026-06-01T00:00:00.000Z',
  'completedAt': null,
  'taskTotalCount': 2,
  'completedTaskCount': 1,
  'progress': [
    {
      'id': 'progress_1',
      'assignmentId': 'assignment_1',
      'taskId': 'task_1',
      'status': 'completed',
      'completedAt': '2026-06-02T00:00:00.000Z',
      'updatedAt': '2026-06-02T00:00:00.000Z',
    },
    {
      'id': 'progress_2',
      'assignmentId': 'assignment_1',
      'taskId': 'task_2',
      'status': 'available',
      'completedAt': null,
      'updatedAt': '2026-06-03T00:00:00.000Z',
    },
  ],
  'createdAt': '2026-06-01T00:00:00.000Z',
  'updatedAt': '2026-06-03T00:00:00.000Z',
};

const _memberSession = MemberSession(
  accessToken: 'member-token',
  member: MemberProfile(
    id: 'member-1',
    email: 'member@example.com',
    displayName: 'Member',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);

const _testAppConfig = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: false,
);
