import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/member_session_models.dart';
import 'package:mbc_walkwith/core/identity/member_session_response_parser.dart';

void main() {
  const parser = MemberSessionResponseParser();

  test('parses a signed-in registration session', () {
    final result = parser.registrationFromEnvelope({
      'data': {
        'status': 'signed_in',
        'session': {'accessToken': 'member-token', 'member': _memberJson},
      },
    });

    expect(result.status, MemberRegistrationStatus.signedIn);
    expect(result.session?.accessToken, 'member-token');
    expect(result.session?.member.id, 'member-1');
  });

  test('parses a registration pending administrator approval', () {
    final result = parser.registrationFromEnvelope({
      'data': {'status': 'pending_approval', 'member': _memberJson},
    });

    expect(result.status, MemberRegistrationStatus.pendingApproval);
    expect(result.member?.email, 'member@example.com');
    expect(result.session, isNull);
  });

  test('parses a registration email challenge', () {
    final result = parser.registrationFromEnvelope({
      'data': {
        'status': 'pending_email_verification',
        'codeRequest': {
          'challengeId': 'challenge-1',
          'expiresInSeconds': 600,
          'resendAfterSeconds': 60,
          'maskedEmail': 'm***@example.com',
        },
      },
    });

    expect(result.status, MemberRegistrationStatus.pendingEmailVerification);
    expect(result.codeRequest?.challengeId, 'challenge-1');
    expect(result.codeRequest?.resendAfterSeconds, 60);
  });

  test('reads the member of a session check or profile save', () {
    expect(
      parser.memberFromEnvelope({
        'data': {'member': _memberJson},
      }).id,
      'member-1',
    );
    for (final response in <Map<String, Object?>>[
      {},
      {'data': 'saved'},
      {'data': <String, Object?>{}},
      {
        'data': {'member': null},
      },
    ]) {
      expect(
        () => parser.memberFromEnvelope(response),
        throwsFormatException,
        reason: '$response',
      );
    }
  });

  test('a member field of the wrong type is a FormatException, never a '
      'TypeError', () {
    for (final (field, value) in <(String, Object)>[
      ('phone', 5),
      ('address', 5),
      ('faithStartYear', '2001'),
      ('baptizedYear', 2001.5),
      ('joinedChurchAt', 20200105),
      ('emergencyContactName', 7),
      ('emergencyContactPhone', 7),
      ('fellowshipGroupId', 7),
    ]) {
      expect(
        () => parser.memberFromEnvelope({
          'data': {
            'member': {..._memberJson, field: value},
          },
        }),
        throwsFormatException,
        reason: field,
      );
    }
    for (final (field, value) in <(String, Object)>[
      ('maskedEmail', 5),
      ('devCode', 123456),
    ]) {
      expect(
        () => parser.codeRequestFromEnvelope({
          'data': {
            'challengeId': 'challenge-1',
            'expiresInSeconds': 600,
            'resendAfterSeconds': 60,
            field: value,
          },
        }),
        throwsFormatException,
        reason: field,
      );
    }
  });

  test('reads when the backend last changed the member', () {
    final member = parser.memberFromEnvelope({
      'data': {'member': _memberJson},
    });
    expect(member.updatedAt, DateTime.utc(2026, 5, 1, 18));
    expect(member.toJson()['updatedAt'], '2026-05-01T18:00:00.000Z');
    for (final value in <Object?>[null, 5, '', 'yesterday']) {
      expect(
        () => parser.memberFromEnvelope({
          'data': {
            'member': {..._memberJson, 'updatedAt': value},
          },
        }),
        throwsFormatException,
        reason: '$value',
      );
    }
  });

  test('rejects an unknown registration state', () {
    expect(
      () => parser.registrationFromEnvelope({
        'data': {'status': 'unexpected'},
      }),
      throwsFormatException,
    );
  });

  test('rejects a malformed password reset challenge', () {
    expect(
      () => parser.codeRequestFromEnvelope({
        'data': {
          'challengeId': 'challenge-1',
          'expiresInSeconds': -1,
          'resendAfterSeconds': 60,
        },
      }),
      throwsFormatException,
    );
  });

  test('rejects unknown member status and role values', () {
    expect(
      () => parser.registrationFromEnvelope({
        'data': {
          'status': 'signed_in',
          'session': {
            'accessToken': 'member-token',
            'member': {..._memberJson, 'status': 'unexpected'},
          },
        },
      }),
      throwsFormatException,
    );
    expect(
      () => parser.registrationFromEnvelope({
        'data': {
          'status': 'signed_in',
          'session': {
            'accessToken': 'member-token',
            'member': {
              ..._memberJson,
              'roles': <Object?>['member', 'unexpected'],
            },
          },
        },
      }),
      throwsFormatException,
    );
  });
}

const _memberJson = <String, Object?>{
  'id': 'member-1',
  'email': 'member@example.com',
  'displayName': 'Member',
  'phone': null,
  'address': null,
  'faithStartYear': null,
  'baptizedYear': null,
  'joinedChurchAt': null,
  'emergencyContactName': null,
  'emergencyContactPhone': null,
  'status': 'active',
  'roles': <Object?>['member'],
  'appLocale': 'en',
  'fellowshipGroupId': null,
  'notificationSettings': <String, Object?>{
    'weeklyBulletin': true,
    'sermonPublished': true,
    'lifePostPublished': true,
    'prayerUpdates': false,
  },
  'updatedAt': '2026-05-01T18:00:00.000Z',
};
