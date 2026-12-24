import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/member_profile_save_order.dart';
import 'package:mbc_walkwith/core/identity/member_session_models.dart';

/// `MemberProfileSaveOrder` keeps the answer with the later `updatedAt`, and
/// goes by send order only when two answers carry the same time. The backend
/// moves `updatedAt` forward by at least a millisecond on every save, so two
/// saves never answer with the same time; the tie rule is the last resort.
void main() {
  final shown = _profile('Shown', DateTime.utc(2026, 6, 1, 12));

  test('an answer with a later time applies, whatever order it was sent '
      'in', () {
    final order = MemberProfileSaveOrder();
    final first = order.send();
    final second = order.send();
    final later = _profile('Later', DateTime.utc(2026, 6, 1, 12, 0, 0, 2));
    final earlier = _profile('Earlier', DateTime.utc(2026, 6, 1, 12, 0, 0, 1));

    expect(order.apply(later, first, shown: shown), isTrue);
    expect(order.apply(earlier, second, shown: later), isFalse);
  });

  test('an answer older than the profile shown never applies', () {
    final order = MemberProfileSaveOrder();
    final sent = order.send();
    final older = _profile('Older', DateTime.utc(2026, 6, 1, 11, 59));

    expect(order.apply(older, sent, shown: shown), isFalse);
  });

  test('answers with the same time go by the order they were sent', () {
    final order = MemberProfileSaveOrder();
    final first = order.send();
    final second = order.send();
    final tiedSecond = _profile('Second', shown.updatedAt!);
    final tiedFirst = _profile('First', shown.updatedAt!);

    // The second save answered first: the first one's tied answer is older.
    expect(order.apply(tiedSecond, second, shown: shown), isTrue);
    expect(order.apply(tiedFirst, first, shown: tiedSecond), isFalse);

    // Sent in order, a tied answer to a later save still applies.
    final inOrder = MemberProfileSaveOrder();
    final one = inOrder.send();
    final two = inOrder.send();
    expect(inOrder.apply(tiedFirst, one, shown: shown), isTrue);
    expect(inOrder.apply(tiedSecond, two, shown: tiedFirst), isTrue);
  });

  test('a profile without a backend time counts as the same time', () {
    final order = MemberProfileSaveOrder();
    final sent = order.send();
    final debugMember = _profile('Debug', null);

    expect(order.apply(debugMember, sent, shown: shown), isTrue);
  });
}

MemberProfile _profile(String displayName, DateTime? updatedAt) {
  return MemberProfile(
    id: 'member-1',
    email: 'member@example.com',
    displayName: displayName,
    roles: const [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
    updatedAt: updatedAt,
  );
}
