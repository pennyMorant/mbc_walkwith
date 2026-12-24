import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/member_profile_field.dart';
import 'package:mbc_walkwith/features/mine/domain/member_profile_changes.dart';

void main() {
  test('the display name is required', () {
    expect(checkMemberProfileChanges({MemberProfileField.displayName: ' A '}), {
      MemberProfileField.displayName: ' A ',
    });
    for (final blank in ['', '   ']) {
      expect(
        () =>
            checkMemberProfileChanges({MemberProfileField.displayName: blank}),
        throwsA(isA<MemberProfileNameRequired>()),
        reason: '"$blank"',
      );
    }
  });

  test('years are whole numbers in the contract range, and an empty year '
      'clears it', () {
    expect(
      checkMemberProfileChanges({
        MemberProfileField.faithStartYear: ' 1900 ',
        MemberProfileField.baptizedYear: '',
      }),
      {
        MemberProfileField.faithStartYear: 1900,
        MemberProfileField.baptizedYear: null,
      },
    );
    expect(
      checkMemberProfileChanges({MemberProfileField.baptizedYear: '2100'}),
      {MemberProfileField.baptizedYear: 2100},
    );
    for (final year in ['1899', '2101', 'not-a-year', '20.5']) {
      expect(
        () =>
            checkMemberProfileChanges({MemberProfileField.baptizedYear: year}),
        throwsA(isA<MemberProfileDateInvalid>()),
        reason: year,
      );
    }
  });

  test('the joined date is a real ISO calendar date or empty', () {
    for (final date in ['', '2024-02-29', '2000-02-29']) {
      expect(
        checkMemberProfileChanges({MemberProfileField.joinedChurchAt: date}),
        {MemberProfileField.joinedChurchAt: date},
      );
    }
    for (final date in [
      '2025-02-29',
      // 1900 is not a leap year; zod's `.date()` refuses it too.
      '1900-02-29',
      '2025-13-01',
      '06/20/2025',
    ]) {
      expect(
        () => checkMemberProfileChanges({
          MemberProfileField.joinedChurchAt: date,
        }),
        throwsA(isA<MemberProfileDateInvalid>()),
        reason: date,
      );
    }
  });

  test('the joined date is sent trimmed, and a blank one clears it', () {
    Map<String, Object?> request(String date) => memberProfileChangesRequest(
      checkMemberProfileChanges({MemberProfileField.joinedChurchAt: date}),
    );

    expect(request(' 2024-02-29 '), {'joinedChurchAt': '2024-02-29'});
    expect(request('   '), {'joinedChurchAt': null});
  });

  test('a text longer than its field takes is refused, after the name and '
      'the dates', () {
    final longAddress = {MemberProfileField.address: 'a' * 241};
    expect(
      () => checkMemberProfileChanges(longAddress),
      throwsA(isA<RequestTextTooLong>()),
    );
    expect(
      () => checkMemberProfileChanges({
        ...longAddress,
        MemberProfileField.faithStartYear: '1800',
      }),
      throwsA(isA<MemberProfileDateInvalid>()),
    );
    expect(
      () => checkMemberProfileChanges({
        ...longAddress,
        MemberProfileField.faithStartYear: '1800',
        MemberProfileField.displayName: ' ',
      }),
      throwsA(isA<MemberProfileNameRequired>()),
    );
  });
}
