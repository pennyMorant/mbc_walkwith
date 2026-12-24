import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/mine/application/member_profile_actions.dart';

void main() {
  final loaded = MemberProfileFormValues.fromProfile(
    const MemberProfile(
      id: 'member-1',
      email: 'member@example.com',
      displayName: 'Member',
      phone: '(626) 555-0100',
      faithStartYear: 2001,
      baptizedYear: 2003,
      roles: [MemberRole.member],
      appLocale: 'en',
      fellowshipGroupId: null,
      notificationSettings: MemberNotificationSettings.defaults,
    ),
  );

  MemberProfileFormValues edit({
    String? displayName,
    String? faithStartYear,
    String? baptizedYear,
  }) {
    return MemberProfileFormValues(
      memberId: loaded.memberId,
      displayName: displayName ?? loaded.displayName,
      phone: loaded.phone,
      address: loaded.address,
      faithStartYear: faithStartYear ?? loaded.faithStartYear,
      baptizedYear: baptizedYear ?? loaded.baptizedYear,
      joinedChurchAt: loaded.joinedChurchAt,
      emergencyContactName: loaded.emergencyContactName,
      emergencyContactPhone: loaded.emergencyContactPhone,
    );
  }

  test('an untouched form changes nothing', () {
    expect(edit().editsFrom(loaded), isEmpty);
    expect(edit(displayName: ' Member ').editsFrom(loaded), isEmpty);
  });

  test('edits are the text of each edited field, as typed', () {
    expect(edit(faithStartYear: '2002', baptizedYear: '').editsFrom(loaded), {
      MemberProfileField.faithStartYear: '2002',
      MemberProfileField.baptizedYear: '',
    });
  });
}
