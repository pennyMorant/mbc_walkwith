import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/reading_plans/data/dto/reading_plan_assignment_dto.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';

void main() {
  test('maps every assignment status in the contract', () {
    const statuses = {
      'not_started': ReadingPlanAssignmentStatus.notStarted,
      'active': ReadingPlanAssignmentStatus.active,
      'completed': ReadingPlanAssignmentStatus.completed,
      'paused': ReadingPlanAssignmentStatus.paused,
      'abandoned': ReadingPlanAssignmentStatus.abandoned,
    };
    expect(
      statuses.values,
      unorderedEquals(ReadingPlanAssignmentStatus.values),
    );

    for (final entry in statuses.entries) {
      final assignment = ReadingPlanAssignmentDto.fromJson({
        ..._assignmentJson,
        'status': entry.key,
      }).toDomain();
      expect(assignment.status, entry.value);
      expect(readingPlanAssignmentStatusWire.wireName(entry.value), entry.key);
    }
  });

  test('rejects assignment statuses outside the contract', () {
    for (final status in ['restarted', 'ACTIVE', '', null, 1]) {
      expect(
        () => ReadingPlanAssignmentDto.fromJson({
          ..._assignmentJson,
          'status': status,
        }),
        throwsFormatException,
        reason: '$status',
      );
    }
  });

  test('assignment getters follow the backend lifecycle', () {
    final expected = {
      ReadingPlanAssignmentStatus.notStarted: (
        inProgress: true,
        open: true,
        history: false,
        completed: false,
        canPause: false,
        canResume: false,
      ),
      ReadingPlanAssignmentStatus.active: (
        inProgress: true,
        open: true,
        history: false,
        completed: false,
        canPause: true,
        canResume: false,
      ),
      ReadingPlanAssignmentStatus.paused: (
        inProgress: false,
        open: true,
        history: false,
        completed: false,
        canPause: false,
        canResume: true,
      ),
      ReadingPlanAssignmentStatus.completed: (
        inProgress: false,
        open: false,
        history: true,
        completed: true,
        canPause: false,
        canResume: false,
      ),
      ReadingPlanAssignmentStatus.abandoned: (
        inProgress: false,
        open: false,
        history: true,
        completed: false,
        canPause: false,
        canResume: false,
      ),
    };
    expect(expected.keys, unorderedEquals(ReadingPlanAssignmentStatus.values));

    for (final entry in expected.entries) {
      final assignment = ReadingPlanAssignmentDto.fromJson({
        ..._assignmentJson,
        'status': readingPlanAssignmentStatusWire.wireName(entry.key),
      }).toDomain();
      final actual = (
        inProgress: assignment.isInProgress,
        open: assignment.isOpen,
        history: assignment.isHistory,
        completed: assignment.isCompleted,
        canPause: assignment.canPause,
        canResume: assignment.canResume,
      );
      expect(actual, entry.value, reason: entry.key.name);
    }
  });
}

const _assignmentJson = <String, Object?>{
  'id': 'assignment_1',
  'planId': 'plan_1',
  'planTitle': 'Gospel of John',
  'planDurationDays': 7,
  'attemptNumber': 1,
  'userType': 'member',
  'userId': 'member-1',
  'sourceType': 'self',
  'sourceId': null,
  'status': 'active',
  'startedAt': '2026-06-02T00:00:00.000Z',
  'completedAt': null,
  'endedAt': null,
  'progress': <Object?>[],
  'createdAt': '2026-06-02T00:00:00.000Z',
  'updatedAt': '2026-06-02T00:00:00.000Z',
};
