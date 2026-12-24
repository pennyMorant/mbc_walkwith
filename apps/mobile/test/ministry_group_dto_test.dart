import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/groups/data/dto/group_material_assignment_dto.dart';
import 'package:mbc_walkwith/features/groups/data/dto/ministry_group_dto.dart';
import 'package:mbc_walkwith/features/groups/domain/group_material_assignment.dart';
import 'package:mbc_walkwith/features/groups/domain/ministry_group.dart';
import 'package:mbc_walkwith/shared/data/dto/visibility_level_wire.dart';

import 'wire_enum_checks.dart';

void main() {
  group('ministry group', () {
    const statuses = {
      'draft': MinistryGroupStatus.draft,
      'active': MinistryGroupStatus.active,
      'paused': MinistryGroupStatus.paused,
      'archived': MinistryGroupStatus.archived,
    };
    const applications = {
      'submitted': GroupApplicationStatus.submitted,
      'approved': GroupApplicationStatus.approved,
      'declined': GroupApplicationStatus.declined,
      'withdrawn': GroupApplicationStatus.withdrawn,
    };
    const memberships = {
      'active': GroupMembershipStatus.active,
      'inactive': GroupMembershipStatus.inactive,
      'leader': GroupMembershipStatus.leader,
    };

    test('maps every contract status and visibility', () {
      expectWireContract(ministryGroupStatusWire, statuses);
      expectWireContract(groupApplicationStatusWire, applications);
      expectWireContract(groupMembershipStatusWire, memberships);

      for (final entry in statuses.entries) {
        expect(_group({'status': entry.key}).status, entry.value);
      }
      for (final entry in applications.entries) {
        final group = _group({'myApplicationStatus': entry.key});
        expect(group.myApplicationStatus, entry.value);
      }
      for (final entry in memberships.entries) {
        final group = _group({'myMembershipStatus': entry.key});
        expect(group.myMembershipStatus, entry.value);
      }
      for (final visibility in VisibilityLevel.values) {
        final wire = visibilityLevelWire.wireName(visibility);
        expect(_group({'visibility': wire}).visibility, visibility);
      }
    });

    test('rejects statuses and visibility outside the contract', () {
      expectRejectsInvalidWireValues((value) => _group({'status': value}));
      expectRejectsInvalidWireValues((value) => _group({'visibility': value}));
      expectRejectsInvalidWireValues(
        (value) => _group({'myApplicationStatus': value}),
        nullable: true,
      );
      expectRejectsInvalidWireValues(
        (value) => _group({'myMembershipStatus': value}),
        nullable: true,
      );
    });

    test('membership and application getters follow the statuses', () {
      for (final entry in {...memberships, null: null}.entries) {
        final group = _group({
          'myApplicationId': null,
          'myApplicationStatus': null,
          'myMembershipStatus': entry.key,
        });
        final isMember =
            entry.value == GroupMembershipStatus.active ||
            entry.value == GroupMembershipStatus.leader;
        expect(group.isMember, isMember, reason: '${entry.key}');
        expect(group.canApply, !isMember, reason: '${entry.key}');
      }
      for (final entry in applications.entries) {
        final group = _group({'myApplicationStatus': entry.key});
        final submitted = entry.value == GroupApplicationStatus.submitted;
        expect(group.hasSubmittedApplication, submitted, reason: entry.key);
        expect(group.canApply, !submitted, reason: entry.key);
      }
    });
  });

  group('group material assignment', () {
    test('maps every contract material type and task status', () {
      const types = {
        'reading_plan': GroupMaterialType.readingPlan,
        'sermon_discussion_guide': GroupMaterialType.sermonDiscussionGuide,
        'course': GroupMaterialType.course,
        'manual': GroupMaterialType.manual,
      };
      const statuses = {
        'assigned': GroupTaskStatus.assigned,
        'in_progress': GroupTaskStatus.inProgress,
        'completed': GroupTaskStatus.completed,
        'needs_follow_up': GroupTaskStatus.needsFollowUp,
      };
      expectWireContract(groupMaterialTypeWire, types);
      expectWireContract(groupTaskStatusWire, statuses);

      for (final entry in types.entries) {
        expect(
          _material({'materialType': entry.key}).materialType,
          entry.value,
        );
      }
      for (final entry in statuses.entries) {
        expect(_material({'status': entry.key}).status, entry.value);
      }
    });

    test('rejects a material type or task status outside the contract', () {
      expectRejectsInvalidWireValues(
        (value) => _material({'materialType': value}),
      );
      expectRejectsInvalidWireValues((value) => _material({'status': value}));
    });
  });
}

MinistryGroup _group(Map<String, Object?> overrides) {
  return MinistryGroupDto.fromJson({..._groupJson, ...overrides}).toDomain();
}

GroupMaterialAssignment _material(Map<String, Object?> overrides) {
  return GroupMaterialAssignmentDto.fromJson({..._materialJson, ...overrides})
      .toDomain();
}

const _groupJson = <String, Object?>{
  'id': 'fellowship-1',
  'name': 'Synthetic Fellowship',
  'description': '',
  'meetingTime': 'Friday 7 PM',
  'location': 'Room 201',
  'leaderName': 'Synthetic Leader',
  'visibility': 'public',
  'status': 'active',
  'capacity': null,
  'memberCount': 8,
  'myApplicationId': 'application-1',
  'myApplicationStatus': 'submitted',
  'myMembershipStatus': null,
  'createdAt': '2026-07-01T12:00:00.000Z',
  'updatedAt': '2026-07-02T12:00:00.000Z',
};

const _materialJson = <String, Object?>{
  'id': 'assignment-1',
  'groupId': 'fellowship-1',
  'materialType': 'course',
  'materialId': 'course-1',
  'title': 'Foundations',
  'status': 'assigned',
  'dueAt': null,
  'createdAt': '2026-07-01T12:00:00.000Z',
  'updatedAt': '2026-07-01T12:00:00.000Z',
};
