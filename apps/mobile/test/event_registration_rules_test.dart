import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/life/domain/event_registration_party_choice.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';

/// The App's registration rules mirror `LifeEventRegistrationService`
/// (`backend/src/modules/life/life_event_registration.service.ts`), so the
/// App never offers a change the backend always refuses.
void main() {
  final now = DateTime.utc(2027, 3, 1, 12);

  group('closing', () {
    test('registration closes at the deadline itself, as the backend '
        'compares deadline <= now', () {
      final post = _event(deadline: now);
      expect(post.registrationClosedAt(now), isTrue);
      expect(post.canRegisterAt(now), isFalse);
      expect(
        post.registrationClosedAt(now.subtract(const Duration(seconds: 1))),
        isFalse,
      );
    });

    test('a closed registration can still be cancelled, not changed', () {
      final post = _event(
        deadline: now.subtract(const Duration(days: 1)),
        status: EventRegistrationStatus.confirmed,
        partySize: 2,
      );
      expect(post.canUpdateRegistrationAt(now), isFalse);
      expect(post.canCancelRegistration, isTrue);
    });

    test('only published public or members posts take registrations', () {
      expect(
        _event(visibility: VisibilityLevel.group).canRegisterAt(now),
        isFalse,
      );
      expect(
        _event(postStatus: LifePostStatus.archived).canRegisterAt(now),
        isFalse,
      );
      expect(
        _event(visibility: VisibilityLevel.members).canRegisterAt(now),
        isTrue,
      );
    });
  });

  group('a checked-in registration', () {
    final post = _event(
      status: EventRegistrationStatus.checkedIn,
      partySize: 2,
    );

    test('cannot be cancelled or changed by the member', () {
      expect(post.canCancelRegistration, isFalse);
      expect(post.canUpdateRegistrationAt(now), isFalse);
      expect(post.canCheckInRegistration, isFalse);
    });

    test('still blocks registering again', () {
      expect(post.canRegisterAt(now), isFalse);
    });
  });

  test('cancelling also needs the post to allow it', () {
    final post = _event(
      status: EventRegistrationStatus.confirmed,
      partySize: 1,
      allowCancellation: false,
    );
    expect(post.canCancelRegistration, isFalse);
  });

  test('a cancelled or absent registration may register again', () {
    for (final status in [
      EventRegistrationStatus.cancelled,
      EventRegistrationStatus.absent,
    ]) {
      expect(
        _event(status: status, partySize: 1).canRegisterAt(now),
        isTrue,
        reason: '$status',
      );
    }
  });

  group('party size limit', () {
    test('a new registration fits the spots left and the post maximum', () {
      expect(_event(capacity: 10, registered: 7).registrationPartySizeLimit, 3);
      expect(_event(capacity: 10, registered: 2).registrationPartySizeLimit, 5);
      expect(
        _event(capacity: null, registered: 90).registrationPartySizeLimit,
        5,
      );
    });

    test('a change may reuse the member\'s own spots', () {
      final post = _event(
        capacity: 10,
        registered: 9,
        status: EventRegistrationStatus.confirmed,
        partySize: 3,
      );
      expect(post.registrationPartySizeLimit, 4);
      expect(post.canUpdateRegistrationAt(now), isTrue);
    });

    test('an overbooked event leaves only what the backend accepts: '
        'registered - mine + size <= capacity', () {
      // A leader added registrations past the capacity; the summary reports
      // no spots left, but the member's own three still count.
      final post = _event(
        capacity: 10,
        registered: 12,
        status: EventRegistrationStatus.confirmed,
        partySize: 3,
      );
      expect(post.registrationPartySizeLimit, 1);

      final overbooked = _event(
        capacity: 10,
        registered: 14,
        status: EventRegistrationStatus.confirmed,
        partySize: 3,
      );
      expect(overbooked.registrationPartySizeLimit, 0);
      expect(overbooked.canUpdateRegistrationAt(now), isFalse);
      expect(overbooked.canCancelRegistration, isTrue);
    });

    test('the form starts with the member\'s party only while the backend '
        'accepts it, and never shrinks it for them', () {
      expect(_event().registrationFormPartySize, 1);
      final fits = _event(
        capacity: 10,
        registered: 9,
        status: EventRegistrationStatus.confirmed,
        partySize: 3,
      );
      expect(fits.registrationFormPartySize, 3);

      final overbooked = _event(
        capacity: 10,
        registered: 12,
        status: EventRegistrationStatus.confirmed,
        partySize: 3,
      );
      expect(overbooked.registrationFormPartySize, isNull);
      expect(overbooked.registrationAcceptsPartySize(1), isTrue);
      expect(overbooked.registrationAcceptsPartySize(3), isFalse);
    });

    test('a pick the event no longer takes is dropped, an untouched form '
        'follows the starting party, and only a saved party that does not '
        'fit is over the limit', () {
      const pickTwo = EventRegistrationPartyChoice.picked(2);
      const pickFive = EventRegistrationPartyChoice.picked(5);
      final fits = _event(
        capacity: 10,
        registered: 9,
        status: EventRegistrationStatus.confirmed,
        partySize: 3,
      );
      expect(fits.registrationPartyOverLimit, isFalse);
      expect(pickTwo.keptFor(fits).size, 2);
      expect(pickFive.keptFor(fits).size, isNull);
      expect(pickFive.keptFor(fits).mustPickAgain, isTrue);
      expect(pickFive.keptFor(fits).keptFor(_event()).size, isNull);

      final overbooked = _event(
        capacity: 10,
        registered: 12,
        status: EventRegistrationStatus.confirmed,
        partySize: 3,
      );
      expect(overbooked.registrationPartyOverLimit, isTrue);
      final untouched = EventRegistrationPartyChoice.startingFor(overbooked);
      expect(untouched.size, isNull);
      expect(untouched.mustPickAgain, isFalse);
      expect(untouched.keptFor(fits).size, 3);
      expect(pickTwo.keptFor(overbooked).size, isNull);

      // A new registration: picked 3, then only 2 spots are left.
      final twoLeft = _event(capacity: 10, registered: 8);
      expect(_event().registrationPartyOverLimit, isFalse);
      expect(EventRegistrationPartyChoice.startingFor(twoLeft).size, 1);
      expect(
        EventRegistrationPartyChoice.startingFor(_event())
            .keptFor(twoLeft)
            .size,
        1,
      );
      expect(
        const EventRegistrationPartyChoice.picked(3).keptFor(twoLeft).size,
        isNull,
      );
    });

    test('a full event takes no new registration', () {
      final post = _event(capacity: 10, registered: 10);
      expect(post.registrationSummary!.isFull, isTrue);
      expect(post.canRegisterAt(now), isFalse);
    });
  });

  test('without a registration summary nothing is offered', () {
    final post = LifePost(
      id: 'event-offline',
      type: LifePostType.event,
      title: 'Picnic',
      body: '',
      meta: '',
      iconName: 'event',
      registrationEnabled: true,
      registrationCapacity: 40,
    );
    expect(post.registrationPartySizeLimit, 0);
    expect(post.canRegisterAt(now), isFalse);
    expect(post.canUpdateRegistrationAt(now), isFalse);
    expect(post.canCancelRegistration, isFalse);
    expect(post.canCheckInRegistration, isFalse);
  });
}

LifePost _event({
  int? capacity = 40,
  int registered = 0,
  EventRegistrationStatus? status,
  int? partySize,
  DateTime? deadline,
  bool allowCancellation = true,
  VisibilityLevel visibility = VisibilityLevel.public,
  LifePostStatus postStatus = LifePostStatus.published,
}) {
  return LifePost(
    id: 'event-1',
    type: LifePostType.event,
    title: 'Picnic',
    body: '',
    meta: '',
    iconName: 'event',
    visibility: visibility,
    status: postStatus,
    registrationEnabled: true,
    registrationCapacity: capacity,
    registrationDeadline: deadline,
    registrationAllowCancellation: allowCancellation,
    registrationMaxPartySize: 5,
    registrationSummary: EventRegistrationSummary(
      enabled: true,
      capacity: capacity,
      registeredCount: registered,
      remainingCount: capacity == null
          ? null
          : (capacity - registered).clamp(0, capacity),
      myRegistrationStatus: status,
      myPartySize: partySize,
      myCheckedInAt: status == EventRegistrationStatus.checkedIn
          ? DateTime.utc(2027, 3, 1, 9)
          : null,
      myCheckInMethod: status == EventRegistrationStatus.checkedIn
          ? EventCheckInMethod.onsiteQr
          : null,
    ),
  );
}
