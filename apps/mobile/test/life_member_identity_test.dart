import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/submission_id.dart';
import 'package:mbc_walkwith/core/identity/current_member.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/care/application/care_actions.dart';
import 'package:mbc_walkwith/features/care/data/care_repository.dart';
import 'package:mbc_walkwith/features/care/domain/care_request.dart';
import 'package:mbc_walkwith/features/life/application/life_post_actions.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/prayer/application/prayer_actions.dart';
import 'package:mbc_walkwith/features/prayer/data/prayer_repository.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_request.dart';

import 'member_session_test_support.dart';

/// Member actions resolve who is acting when they run, not when a screen was
/// built: a restoring session is waited for, never sent as a guest.
void main() {
  late Completer<MemberSession?> restore;
  late _Sent sent;
  late ProviderContainer container;

  setUp(() {
    restore = Completer<MemberSession?>();
    sent = _Sent();
    container = ProviderContainer.test(
      overrides: [
        memberSessionProvider.overrideWith(
          () => ControlledMemberSessionNotifier(restore.future),
        ),
        prayerRepositoryProvider.overrideWithValue(_PrayerRepository(sent)),
        careRepositoryProvider.overrideWithValue(_CareRepository(sent)),
        lifeRepositoryProvider.overrideWithValue(_LifeRepository(sent)),
      ],
    );
  });

  test('a prayer waits for session restore and goes as the member', () async {
    final submit = container
        .read(prayerActionsProvider)
        .submit(
          submission: SubmissionId(),
          title: 'Prayer',
          body: 'Please pray.',
          visibility: PrayerVisibility.private,
          submitterName: 'Typed before restore',
        );
    await _settle();
    expect(sent.prayers, isEmpty);

    restore.complete(_member);
    await submit;

    expect(sent.prayers, ['member-token']);
    expect(sent.prayerNames, [null]);
  });

  test('a guest prayer keeps the submitter name', () async {
    restore.complete(null);

    await container
        .read(prayerActionsProvider)
        .submit(
          submission: SubmissionId(),
          title: 'Prayer',
          body: 'Please pray.',
          visibility: PrayerVisibility.private,
          submitterName: 'Visitor',
        );

    expect(sent.prayers, [null]);
    expect(sent.prayerNames, ['Visitor']);
  });

  test('a care request waits for session restore', () async {
    final submit = container
        .read(careActionsProvider)
        .submit(
          submission: SubmissionId(),
          title: 'Care',
          body: 'Please call.',
          privacyLevel: CarePrivacyLevel.pastoralOnly,
        );
    await _settle();
    expect(sent.care, isEmpty);

    restore.complete(_member);
    await submit;

    expect(sent.care, ['member-token']);
  });

  test('a guest care request is refused without a request', () async {
    restore.complete(null);

    await expectLater(
      container
          .read(careActionsProvider)
          .submit(
            submission: SubmissionId(),
            title: 'Care',
            body: 'Please call.',
            privacyLevel: CarePrivacyLevel.pastoralOnly,
          ),
      throwsA(isA<MemberSignInRequired>()),
    );
    expect(sent.care, isEmpty);
  });

  test('event registration waits for session restore', () async {
    final register = container
        .read(lifePostActionsProvider)
        .registerForEvent(_post.id, partySize: 2);
    await _settle();
    expect(sent.registrations, isEmpty);

    restore.complete(_member);
    await register;

    expect(sent.registrations, ['member-token']);
  });

  test('a guest event check-in is refused without a request', () async {
    restore.complete(null);

    await expectLater(
      container.read(lifePostActionsProvider).checkInWithCode('code-1'),
      throwsA(isA<MemberSignInRequired>()),
    );
    expect(sent.checkIns, isEmpty);
  });
}

Future<void> _settle() async {
  for (var i = 0; i < 20; i += 1) {
    await Future<void>.delayed(Duration.zero);
  }
}

/// Access tokens each request was sent with; `null` is a guest.
class _Sent {
  final prayers = <String?>[];
  final prayerNames = <String?>[];
  final care = <String>[];
  final registrations = <String>[];
  final checkIns = <String>[];
}

class _PrayerRepository extends MockPrayerRepository {
  _PrayerRepository(this.sent);

  final _Sent sent;

  @override
  Future<PrayerRequest> submitRequest({
    required String clientRequestId,
    required String title,
    required String body,
    required PrayerVisibility visibility,
    String? submitterName,
    MemberSession? session,
  }) {
    sent.prayers.add(session?.accessToken);
    sent.prayerNames.add(submitterName);
    return super.submitRequest(
      clientRequestId: clientRequestId,
      title: title,
      body: body,
      visibility: visibility,
      submitterName: submitterName,
      session: session,
    );
  }
}

class _CareRepository extends MockCareRepository {
  _CareRepository(this.sent);

  final _Sent sent;

  @override
  Future<CareRequest> submitRequest({
    required MemberSession session,
    required String clientRequestId,
    required String title,
    required String body,
    required CarePrivacyLevel privacyLevel,
  }) {
    sent.care.add(session.accessToken);
    return super.submitRequest(
      session: session,
      clientRequestId: clientRequestId,
      title: title,
      body: body,
      privacyLevel: privacyLevel,
    );
  }
}

/// Only the member writes these tests send; anything else fails the test.
class _LifeRepository extends LifeRepository {
  _LifeRepository(this.sent);

  final _Sent sent;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);

  @override
  Future<LifePost> registerForEvent(
    String postId,
    MemberSession session, {
    required int partySize,
    String? note,
  }) async {
    sent.registrations.add(session.accessToken);
    return _post;
  }

  @override
  Future<LifePost> checkInEventRegistrationWithCode(
    String code,
    MemberSession session,
  ) async {
    sent.checkIns.add(session.accessToken);
    return _post;
  }
}

const _member = MemberSession(
  accessToken: 'member-token',
  member: MemberProfile(
    id: 'member-1',
    email: 'member@example.com',
    displayName: 'Member',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);

const _post = LifePost(
  id: 'event-1',
  type: LifePostType.event,
  title: 'Synthetic event',
  body: 'Body',
  meta: '',
  iconName: 'event',
);
