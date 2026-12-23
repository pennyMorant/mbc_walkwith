import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/life/data/dto/care_request_dto.dart';
import 'package:mbc_walkwith/features/life/domain/care_request.dart';

import 'wire_enum_checks.dart';

void main() {
  test('maps every contract status and privacy level', () {
    const statuses = {
      'submitted': CareRequestStatus.submitted,
      'assigned': CareRequestStatus.assigned,
      'in_progress': CareRequestStatus.inProgress,
      'resolved': CareRequestStatus.resolved,
      'archived': CareRequestStatus.archived,
    };
    const privacyLevels = {
      'pastoral_only': CarePrivacyLevel.pastoralOnly,
      'assigned_team': CarePrivacyLevel.assignedTeam,
      'admin_restricted': CarePrivacyLevel.adminRestricted,
    };
    expectWireContract(careRequestStatusWire, statuses);
    expectWireContract(carePrivacyLevelWire, privacyLevels);

    for (final entry in statuses.entries) {
      expect(_care({'status': entry.key}).status, entry.value);
    }
    for (final entry in privacyLevels.entries) {
      expect(_care({'privacyLevel': entry.key}).privacyLevel, entry.value);
    }
  });

  test('rejects a status or privacy level outside the contract', () {
    expectRejectsInvalidWireValues((value) => _care({'status': value}));
    expectRejectsInvalidWireValues((value) => _care({'privacyLevel': value}));
  });

  test('a request is active until it is resolved or archived', () {
    const active = {
      CareRequestStatus.submitted: true,
      CareRequestStatus.assigned: true,
      CareRequestStatus.inProgress: true,
      CareRequestStatus.resolved: false,
      CareRequestStatus.archived: false,
    };
    expect(active.keys, unorderedEquals(CareRequestStatus.values));

    for (final entry in active.entries) {
      final status = careRequestStatusWire.wireName(entry.key);
      expect(_care({'status': status}).isActive, entry.value, reason: status);
    }
  });
}

CareRequest _care(Map<String, Object?> overrides) {
  return CareRequestDto.fromJson({..._validCare, ...overrides}).toDomain();
}

const _validCare = <String, Object?>{
  'id': 'care-1',
  'userId': 'member-1',
  'memberDisplayName': 'Synthetic Member',
  'memberEmail': 'member@example.com',
  'title': 'Pastoral care',
  'body': 'Please call me this week.',
  'status': 'submitted',
  'privacyLevel': 'pastoral_only',
  'assigneeName': '',
  'nextFollowUpAt': null,
  'createdAt': '2026-06-20T18:00:00.000Z',
  'updatedAt': '2026-06-21T18:00:00.000Z',
};
