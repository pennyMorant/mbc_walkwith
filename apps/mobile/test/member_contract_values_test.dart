import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/member_session_models.dart';
import 'package:mbc_walkwith/core/identity/member_session_response_parser.dart';
import 'package:mbc_walkwith/features/mine/presentation/member_profile_labels.dart';
import 'package:mbc_walkwith/l10n/app_localizations_en.dart';

import 'wire_enum_checks.dart';

/// The member's status and roles and the registration answer's status are
/// closed contract values (`packages/api_contracts/src/members.ts`,
/// `auth.ts`).
void main() {
  const parser = MemberSessionResponseParser();

  test('reads exactly the contract values', () {
    expectWireContract(memberStatusWire, const {
      'active': MemberStatus.active,
      'inactive': MemberStatus.inactive,
      'pending': MemberStatus.pending,
      'blocked': MemberStatus.blocked,
    });
    expectWireContract(memberRoleWire, const {
      'member': MemberRole.member,
      'leader': MemberRole.leader,
      'pastor': MemberRole.pastor,
    });
    expectWireContract(memberRegistrationStatusWire, const {
      'signed_in': MemberRegistrationStatus.signedIn,
      'pending_email_verification':
          MemberRegistrationStatus.pendingEmailVerification,
      'pending_approval': MemberRegistrationStatus.pendingApproval,
    });
  });

  test('a stored profile reads back with its status and roles', () {
    final member = MemberProfile.fromJson({
      ..._memberJson,
      'status': 'pending',
      'roles': <Object?>['leader', 'pastor'],
    });
    expect(member.status, MemberStatus.pending);
    expect(member.roles, [MemberRole.leader, MemberRole.pastor]);

    final stored = member.toJson();
    expect(stored['status'], 'pending');
    expect(stored['roles'], ['leader', 'pastor']);
    final restored = MemberProfile.fromJson(stored);
    expect(restored.status, MemberStatus.pending);
    expect(restored.roles, member.roles);
  });

  test('a status or role outside the contract fails the answer', () {
    expectRejectsInvalidWireValues(
      (value) => MemberProfile.fromJson({..._memberJson, 'status': value}),
    );
    expectRejectsInvalidWireValues(
      (value) => MemberProfile.fromJson({
        ..._memberJson,
        'roles': <Object?>['member', value],
      }),
    );
    expectRejectsInvalidWireValues(
      (value) => parser.registrationFromEnvelope({
        'data': {'status': value, 'member': _memberJson},
      }),
    );
  });

  test('a Firebase sign-in never waits for email verification', () {
    final pending = parser.firebaseSignInFromEnvelope({
      'data': {'status': 'pending_approval', 'member': _memberJson},
    });
    expect(pending.status, MemberRegistrationStatus.pendingApproval);
    expect(
      () => parser.firebaseSignInFromEnvelope({
        'data': {
          'status': 'pending_email_verification',
          'codeRequest': <String, Object?>{},
        },
      }),
      throwsFormatException,
    );
  });

  test('a verified code is signed in unless it waits for approval', () {
    final signedIn = parser.verificationFromEnvelope({
      'data': {'accessToken': 'member-token', 'member': _memberJson},
    });
    expect(signedIn.status, MemberRegistrationStatus.signedIn);
    final pending = parser.verificationFromEnvelope({
      'data': {'status': 'pending_approval', 'member': _memberJson},
    });
    expect(pending.status, MemberRegistrationStatus.pendingApproval);
    expect(pending.session, isNull);
  });

  test('every status and role has its own label', () {
    final l10n = AppLocalizationsEn();
    expect(
      {
        for (final status in MemberStatus.values)
          memberStatusLabel(l10n, status),
      },
      {'Active', 'Inactive', 'Pending', 'Blocked'},
    );
    expect(
      {for (final role in MemberRole.values) memberRoleLabel(l10n, role)},
      {'Member', 'Leader', 'Pastor'},
    );
  });
}

const _memberJson = <String, Object?>{
  'id': 'member-1',
  'email': 'member@example.com',
  'displayName': 'Member',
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
