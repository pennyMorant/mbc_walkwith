import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/reading_plans/data/dto/reading_plan_assignment_dto.dart';
import 'package:mbc_walkwith/features/reading_plans/data/dto/reading_plan_dto.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';

import 'wire_enum_checks.dart';

void main() {
  group('reading plan template', () {
    test('maps every status and visibility in the contract', () {
      const statuses = {
        'draft': ReadingPlanStatus.draft,
        'published': ReadingPlanStatus.published,
        'paused': ReadingPlanStatus.paused,
        'archived': ReadingPlanStatus.archived,
      };
      const visibilities = {
        'public': ReadingPlanVisibility.public,
        'members': ReadingPlanVisibility.members,
      };
      expectWireContract(readingPlanStatusWire, statuses);
      expectWireContract(readingPlanVisibilityWire, visibilities);

      for (final entry in statuses.entries) {
        final plan = _plan({'status': entry.key});
        expect(plan.status, entry.value);
        expect(plan.isPublished, entry.value == ReadingPlanStatus.published);
      }
      for (final entry in visibilities.entries) {
        expect(_plan({'visibility': entry.key}).visibility, entry.value);
      }
    });

    test('rejects a status or visibility outside the contract', () {
      expectRejectsInvalidWireValues((value) => _plan({'status': value}));
      expectRejectsInvalidWireValues((value) => _plan({'visibility': value}));
      expect(() => _plan({'visibility': 'group'}), throwsFormatException);
    });
  });

  group('reading plan day progress', () {
    test('maps every day status in the contract', () {
      const statuses = {
        'available': ReadingPlanDayProgressStatus.available,
        'completed': ReadingPlanDayProgressStatus.completed,
        'missed': ReadingPlanDayProgressStatus.missed,
      };
      expectWireContract(readingPlanDayProgressStatusWire, statuses);

      for (final entry in statuses.entries) {
        final progress = _progress({'status': entry.key});
        expect(progress.status, entry.value);
        expect(
          progress.isCompleted,
          entry.value == ReadingPlanDayProgressStatus.completed,
        );
      }
    });

    test('rejects a day status outside the contract', () {
      expectRejectsInvalidWireValues((value) => _progress({'status': value}));
    });
  });

  group('reading plan assignment', () {
    test('maps every user and source type in the contract', () {
      const userTypes = {
        'member': ReadingPlanUserType.member,
        'external': ReadingPlanUserType.external,
      };
      const sourceTypes = {
        'self': ReadingPlanAssignmentSourceType.self,
        'admin': ReadingPlanAssignmentSourceType.admin,
        'group': ReadingPlanAssignmentSourceType.group,
        'course': ReadingPlanAssignmentSourceType.course,
        'discipleship': ReadingPlanAssignmentSourceType.discipleship,
      };
      expectWireContract(readingPlanUserTypeWire, userTypes);
      expectWireContract(readingPlanAssignmentSourceTypeWire, sourceTypes);

      for (final entry in userTypes.entries) {
        expect(_assignment({'userType': entry.key}).userType, entry.value);
      }
      for (final entry in sourceTypes.entries) {
        expect(_assignment({'sourceType': entry.key}).sourceType, entry.value);
      }
    });

    test('rejects a user or source type outside the contract', () {
      expectRejectsInvalidWireValues(
        (value) => _assignment({'userType': value}),
      );
      expectRejectsInvalidWireValues(
        (value) => _assignment({'sourceType': value}),
      );
    });

    test('rejects a progress entry with a status outside the contract', () {
      expect(
        () => _assignment({
          'progress': [
            {..._progressJson, 'status': 'done'},
          ],
        }),
        throwsFormatException,
      );
    });
  });
}

ReadingPlan _plan(Map<String, Object?> overrides) {
  return ReadingPlanDto.fromJson({..._planJson, ...overrides}).toDomain();
}

ReadingPlanDayProgress _progress(Map<String, Object?> overrides) {
  return ReadingPlanDayProgressDto.fromJson({..._progressJson, ...overrides})
      .toDomain();
}

ReadingPlanAssignment _assignment(Map<String, Object?> overrides) {
  return ReadingPlanAssignmentDto.fromJson({..._assignmentJson, ...overrides})
      .toDomain();
}

const _planJson = <String, Object?>{
  'id': 'plan_1',
  'title': 'Gospel of John',
  'description': 'A weekly plan.',
  'status': 'published',
  'visibility': 'public',
  'locale': 'en',
  'durationDays': 7,
  'createdAt': '2026-06-01T00:00:00.000Z',
  'updatedAt': '2026-06-01T00:00:00.000Z',
};

const _progressJson = <String, Object?>{
  'id': 'progress_1',
  'assignmentId': 'assignment_1',
  'dayId': 'day_1',
  'status': 'completed',
  'note': '',
  'completedAt': '2026-06-02T12:00:00.000Z',
  'updatedAt': '2026-06-02T12:00:00.000Z',
};

const _assignmentJson = <String, Object?>{
  'id': 'assignment_1',
  'planId': 'plan_1',
  'planTitle': 'Gospel of John',
  'planDurationDays': 7,
  'attemptNumber': 1,
  'userType': 'external',
  'userId': 'installation-1',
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
