import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/life/data/dto/life_post_dto.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';

import 'wire_enum_checks.dart';

void main() {
  test('rejects unsupported life post type', () {
    for (final type in ['custom', 'Event', '', null, 3]) {
      expect(
        () => LifePostDto.fromJson({..._validLifePostJson(), 'type': type}),
        throwsFormatException,
        reason: '$type',
      );
    }
  });

  test('maps every contract life post type to the domain enum', () {
    const types = {
      'weekly_bulletin': LifePostType.weeklyBulletin,
      'sunday': LifePostType.sunday,
      'announcement': LifePostType.announcement,
      'event': LifePostType.event,
      'fellowship': LifePostType.fellowship,
      'group': LifePostType.group,
      'course': LifePostType.course,
      'serving': LifePostType.serving,
      'prayer': LifePostType.prayer,
      'care': LifePostType.care,
      'giving': LifePostType.giving,
    };
    expect(types.values, unorderedEquals(LifePostType.values));

    for (final entry in types.entries) {
      final post = LifePostDto.fromJson({
        ..._validLifePostJson(),
        'type': entry.key,
      }).toDomain();
      expect(post.type, entry.value);
      expect(lifePostTypeWire.wireName(entry.value), entry.key);
    }
  });

  test('maps every contract status and visibility to the domain enum', () {
    const statuses = {
      'draft': LifePostStatus.draft,
      'needs_review': LifePostStatus.needsReview,
      'published': LifePostStatus.published,
      'archived': LifePostStatus.archived,
    };
    const visibilities = {
      'public': VisibilityLevel.public,
      'members': VisibilityLevel.members,
      'group': VisibilityLevel.group,
      'private': VisibilityLevel.private,
    };
    expectWireContract(lifePostStatusWire, statuses);
    expectWireContract(visibilityLevelWire, visibilities);

    for (final entry in statuses.entries) {
      final json = {..._validLifePostJson(), 'status': entry.key};
      expect(LifePostDto.fromJson(json).toDomain().status, entry.value);
    }
    for (final entry in visibilities.entries) {
      final json = {..._validLifePostJson(), 'visibility': entry.key};
      expect(LifePostDto.fromJson(json).toDomain().visibility, entry.value);
    }
  });

  test('rejects a status or visibility outside the contract', () {
    for (final key in ['status', 'visibility']) {
      expectRejectsInvalidWireValues(
        (value) => LifePostDto.fromJson({..._validLifePostJson(), key: value}),
      );
      expect(
        () => LifePostDto.fromJson(_validLifePostJson()..remove(key)),
        throwsFormatException,
        reason: 'missing $key',
      );
    }
  });

  test('maps every registration status and check-in method', () {
    const statuses = {
      'confirmed': EventRegistrationStatus.confirmed,
      'cancelled': EventRegistrationStatus.cancelled,
      'checked_in': EventRegistrationStatus.checkedIn,
      'absent': EventRegistrationStatus.absent,
    };
    const methods = {
      'member_self': EventCheckInMethod.memberSelf,
      'onsite_qr': EventCheckInMethod.onsiteQr,
      'admin_manual': EventCheckInMethod.adminManual,
    };
    expectWireContract(eventRegistrationStatusWire, statuses);
    expectWireContract(eventCheckInMethodWire, methods);

    for (final entry in statuses.entries) {
      final json = _validLifePostJson();
      _summary(json)['myRegistrationStatus'] = entry.key;
      if (entry.value != EventRegistrationStatus.checkedIn) {
        _summary(json)
          ..['myCheckedInAt'] = null
          ..['myCheckInMethod'] = null;
      }
      final summary = LifePostDto.fromJson(json).toDomain().registrationSummary;
      expect(summary?.myRegistrationStatus, entry.value);
    }
    for (final entry in methods.entries) {
      final json = _validLifePostJson();
      _summary(json)['myCheckInMethod'] = entry.key;
      final summary = LifePostDto.fromJson(json).toDomain().registrationSummary;
      expect(summary?.myCheckInMethod, entry.value);
    }
  });

  test('reads no registration as null and rejects values outside the '
      'contract', () {
    final json = _validLifePostJson();
    _summary(json)
      ..['myRegistrationStatus'] = null
      ..['myPartySize'] = null
      ..['myNote'] = null
      ..['myCheckedInAt'] = null
      ..['myCheckInMethod'] = null;
    final summary = LifePostDto.fromJson(json).toDomain().registrationSummary;
    expect(summary?.myRegistrationStatus, isNull);
    expect(summary?.myCheckInMethod, isNull);

    for (final key in ['myRegistrationStatus', 'myCheckInMethod']) {
      expectRejectsInvalidWireValues((value) {
        final json = _validLifePostJson();
        _summary(json)[key] = value;
        return LifePostDto.fromJson(json);
      }, nullable: true);
    }
  });

  test('parses canonical checked-in event state into typed domain values', () {
    final post = LifePostDto.fromJson(_validLifePostJson()).toDomain();

    expect(
      post.registrationSummary?.myRegistrationStatus,
      EventRegistrationStatus.checkedIn,
    );
    expect(
      post.registrationSummary?.myCheckInMethod,
      EventCheckInMethod.onsiteQr,
    );
    expect(post.registrationSummary?.remainingCount, 8);
  });

  test('rejects unsupported registration status', () {
    final json = _validLifePostJson();
    _summary(json)['myRegistrationStatus'] = 'waiting';

    expect(() => LifePostDto.fromJson(json), throwsFormatException);
  });

  test('rejects malformed dates and inconsistent registration counts', () {
    final badDate = _validLifePostJson()..['updatedAt'] = 'not-a-date';
    final badCount = _validLifePostJson();
    _summary(badCount)['remainingCount'] = 7;

    expect(() => LifePostDto.fromJson(badDate), throwsFormatException);
    expect(() => LifePostDto.fromJson(badCount), throwsFormatException);
  });

  test('rejects checked-in state without canonical attendance metadata', () {
    final json = _validLifePostJson();
    _summary(json)['myCheckedInAt'] = null;

    expect(() => LifePostDto.fromJson(json), throwsFormatException);
  });

  test('rejects summary configuration that disagrees with the post', () {
    final json = _validLifePostJson();
    _summary(json)['capacity'] = 12;

    expect(() => LifePostDto.fromJson(json), throwsFormatException);
  });
}

Map<String, Object?> _validLifePostJson() {
  return {
    'id': 'event-1',
    'type': 'fellowship',
    'title': 'Friday Fellowship',
    'body': 'Dinner and prayer.',
    'meta': 'Friday 7:30 PM',
    'iconName': 'groups',
    'startsAt': '2026-07-17T19:30:00.000Z',
    'endsAt': '2026-07-17T21:00:00.000Z',
    'visibility': 'members',
    'status': 'published',
    'imageUrl': null,
    'sort': 50,
    'ctaLabel': null,
    'ctaUrl': null,
    'registrationEnabled': true,
    'registrationCapacity': 10,
    'registrationDeadline': '2026-07-17T18:00:00.000Z',
    'registrationAllowCancellation': true,
    'registrationMaxPartySize': 4,
    'registrationSummary': <String, Object?>{
      'enabled': true,
      'capacity': 10,
      'registeredCount': 2,
      'remainingCount': 8,
      'myRegistrationStatus': 'checked_in',
      'myPartySize': 2,
      'myNote': 'Need two seats.',
      'myCheckedInAt': '2026-07-17T19:25:00.000Z',
      'myCheckInMethod': 'onsite_qr',
    },
    'updatedAt': '2026-07-10T18:00:00.000Z',
    'isRead': false,
    'readAt': null,
  };
}

Map<String, Object?> _summary(Map<String, Object?> json) =>
    json['registrationSummary']! as Map<String, Object?>;
