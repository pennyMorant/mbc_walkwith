import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/prayer/data/dto/prayer_request_dto.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_request.dart';

import 'wire_enum_checks.dart';

void main() {
  test('maps a complete prayer response into the domain model', () {
    final request = readPrayerResponse({
      'data': _validPrayer,
      'meta': <String, Object?>{},
    });

    expect(request.id, 'prayer-1');
    expect(request.visibility, PrayerVisibility.group);
    expect(request.groupId, 'friday-fellowship');
    expect(request.status, PrayerStatus.approved);
  });

  test('maps every contract status and visibility', () {
    const statuses = {
      'pending': PrayerStatus.pending,
      'approved': PrayerStatus.approved,
      'hidden': PrayerStatus.hidden,
      'archived': PrayerStatus.archived,
    };
    const visibilities = {
      'private': PrayerVisibility.private,
      'public': PrayerVisibility.public,
      'group': PrayerVisibility.group,
      'members': PrayerVisibility.members,
    };
    expectWireContract(prayerStatusWire, statuses);
    expectWireContract(prayerVisibilityWire, visibilities);

    for (final entry in statuses.entries) {
      final json = {..._validPrayer, 'status': entry.key};
      expect(PrayerRequestDto.fromJson(json).toDomain().status, entry.value);
    }
    for (final entry in visibilities.entries) {
      final isGroup = entry.value == PrayerVisibility.group;
      final request = PrayerRequestDto.fromJson({
        ..._validPrayer,
        'visibility': entry.key,
        'groupId': isGroup ? 'friday-fellowship' : null,
      }).toDomain();
      expect(request.visibility, entry.value);
    }
  });

  test('rejects a status or visibility outside the contract', () {
    expectRejectsInvalidWireValues(
      (value) => PrayerRequestDto.fromJson({..._validPrayer, 'status': value}),
    );
    expectRejectsInvalidWireValues(
      (value) => PrayerRequestDto.fromJson({
        ..._validPrayer,
        'visibility': value,
        'groupId': null,
      }),
    );
  });

  test('rejects malformed envelopes instead of returning an empty feed', () {
    expect(() => readPrayerItems(const {}), throwsFormatException);
    expect(
      () => readPrayerItems(const {
        'data': {
          'items': ['not-an-object'],
        },
      }),
      throwsFormatException,
    );
  });

  test('rejects unsupported state and invalid group scope', () {
    expect(
      () => PrayerRequestDto.fromJson({..._validPrayer, 'status': 'unknown'}),
      throwsFormatException,
    );
    expect(
      () => PrayerRequestDto.fromJson({..._validPrayer, 'groupId': null}),
      throwsFormatException,
    );
    expect(
      () =>
          PrayerRequestDto.fromJson({..._validPrayer, 'visibility': 'private'}),
      throwsFormatException,
    );
  });

  test('rejects missing identifiers and impossible timestamps', () {
    expect(
      () => PrayerRequestDto.fromJson({..._validPrayer, 'id': ''}),
      throwsFormatException,
    );
    expect(
      () => PrayerRequestDto.fromJson({
        ..._validPrayer,
        'updatedAt': '2026-06-20T10:00:00.000Z',
      }),
      throwsFormatException,
    );
  });
}

const _validPrayer = <String, Object?>{
  'id': 'prayer-1',
  'title': 'Group care',
  'body': 'Please pray for our fellowship group.',
  'visibility': 'group',
  'groupId': 'friday-fellowship',
  'status': 'approved',
  'submitterName': 'Member',
  'createdAt': '2026-06-21T18:00:00.000Z',
  'updatedAt': '2026-06-21T18:20:00.000Z',
};
