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

  test('maps care requests without exposing admin-only fields', () {
    final request = CareRequestDto.fromJson({
      'id': 'care-1',
      'userId': 'member-1',
      'memberDisplayName': 'Grace Member',
      'memberEmail': 'grace@example.com',
      'title': 'Pastoral care',
      'body': 'Please call me this week.',
      'status': 'assigned',
      'privacyLevel': 'pastoral_only',
      'assigneeName': 'Pastor Lee',
      'nextFollowUpAt': '2026-07-10T18:00:00.000Z',
      'createdAt': '2026-06-20T18:00:00.000Z',
      'updatedAt': '2026-06-21T18:00:00.000Z',
      'internalNote': 'Admin-only note',
      'followUps': [
        {'note': 'Admin-only follow-up'},
      ],
    }).toDomain();

    expect(request.id, 'care-1');
    expect(request.status, CareRequestStatus.assigned);
    expect(request.assigneeName, 'Pastor Lee');
    expect(
      () => (request as dynamic).internalNote,
      throwsA(isA<NoSuchMethodError>()),
    );
    expect(
      () => (request as dynamic).followUps,
      throwsA(isA<NoSuchMethodError>()),
    );
  });

  test('rejects malformed care response envelopes and items', () {
    expect(
      () => readCareRequestItems(const {}),
      throwsA(isA<FormatException>()),
    );
    expect(
      () => readCareRequestItems({
        'data': {
          'items': ['not-an-object'],
        },
      }),
      throwsA(isA<FormatException>()),
    );
  });

  test('rejects unsupported care state and malformed timestamps', () {
    final valid = <String, Object?>{
      'id': 'care-1',
      'userId': 'member-1',
      'memberDisplayName': 'Grace Member',
      'memberEmail': 'grace@example.com',
      'title': 'Pastoral care',
      'body': 'Please call me this week.',
      'status': 'submitted',
      'privacyLevel': 'pastoral_only',
      'assigneeName': '',
      'nextFollowUpAt': null,
      'createdAt': '2026-06-20T18:00:00.000Z',
      'updatedAt': '2026-06-21T18:00:00.000Z',
    };

    expect(
      () => CareRequestDto.fromJson({...valid, 'status': 'unknown'}),
      throwsA(isA<FormatException>()),
    );
    expect(
      () => CareRequestDto.fromJson({...valid, 'createdAt': 'not-a-date'}),
      throwsA(isA<FormatException>()),
    );
    expect(
      () => CareRequestDto.fromJson({
        ...valid,
        'updatedAt': '2026-06-19T18:00:00.000Z',
      }),
      throwsA(isA<FormatException>()),
    );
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
