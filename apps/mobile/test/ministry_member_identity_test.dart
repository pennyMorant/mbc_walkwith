import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/submission_id.dart';
import 'package:mbc_walkwith/core/identity/current_member.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/courses/application/course_actions.dart';
import 'package:mbc_walkwith/features/courses/data/course_repository.dart';
import 'package:mbc_walkwith/features/groups/application/group_actions.dart';
import 'package:mbc_walkwith/features/groups/data/group_repository.dart';
import 'package:mbc_walkwith/features/groups/domain/ministry_group.dart';
import 'package:mbc_walkwith/features/serving/application/serving_actions.dart';
import 'package:mbc_walkwith/features/serving/data/serving_repository.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_assignment.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_availability.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_check_in.dart';

import 'member_session_test_support.dart';

/// Group, course and serving actions resolve who is acting when they run,
/// not when a screen was built: a restoring session is waited for, a guest
/// is refused before anything is sent, and each request carries the member
/// signed in at that moment.
void main() {
  late Completer<MemberSession?> restore;
  late List<String> sent;
  late ProviderContainer container;

  setUp(() {
    restore = Completer<MemberSession?>();
    sent = [];
    container = ProviderContainer.test(
      overrides: [
        memberSessionProvider.overrideWith(
          () => ControlledMemberSessionNotifier(restore.future),
        ),
        groupRepositoryProvider.overrideWithValue(_GroupRepository(sent)),
        courseRepositoryProvider.overrideWithValue(_CourseRepository(sent)),
        servingRepositoryProvider.overrideWithValue(_ServingRepository(sent)),
      ],
    );
  });

  /// Signs [member] in and lets the switch land, as it has by the time the
  /// person acts on the next screen.
  Future<void> switchTo(MemberSession member) async {
    (container.read(
      memberSessionProvider.notifier,
    ) as ControlledMemberSessionNotifier).adopt(member);
    await _settle();
  }

  test('a group application waits for session restore', () async {
    final apply = container.read(groupActionsProvider).apply(_group);
    await _settle();
    expect(sent, isEmpty);

    restore.complete(_member);
    await apply;

    expect(sent, ['apply group-1 member-token']);
  });

  test('a guest group application or withdrawal sends nothing', () async {
    restore.complete(null);
    final actions = container.read(groupActionsProvider);

    await expectLater(
      actions.apply(_group),
      throwsA(isA<MemberSignInRequired>()),
    );
    await expectLater(
      actions.withdraw(_group),
      throwsA(isA<MemberSignInRequired>()),
    );
    expect(sent, isEmpty);
  });

  test('group actions go as the member signed in when each runs', () async {
    restore.complete(_member);
    final actions = container.read(groupActionsProvider);
    await actions.apply(_group);

    await switchTo(_otherMember);
    await actions.withdraw(_group);

    expect(sent, [
      'apply group-1 member-token',
      'withdraw group-1 other-token',
    ]);
  });

  test('a course enrollment waits for session restore', () async {
    final enroll = container.read(courseActionsProvider).enroll('course-1');
    await _settle();
    expect(sent, isEmpty);

    restore.complete(_member);
    await enroll;

    expect(sent, ['enroll course-1 member-token']);
  });

  test('a guest course enrollment sends nothing', () async {
    restore.complete(null);

    await expectLater(
      container.read(courseActionsProvider).enroll('course-1'),
      throwsA(isA<MemberSignInRequired>()),
    );
    expect(sent, isEmpty);
  });

  test('course enrollment goes as the member signed in when it runs', () async {
    restore.complete(_member);
    final actions = container.read(courseActionsProvider);
    await actions.enroll('course-1');

    await switchTo(_otherMember);
    await actions.enroll('course-2');

    expect(sent, [
      'enroll course-1 member-token',
      'enroll course-2 other-token',
    ]);
  });

  test('serving responses wait for session restore', () async {
    final actions = container.read(servingActionsProvider);
    final responses = Future.wait([
      actions.confirm('serving-1'),
      actions.requestLeave('serving-1'),
      actions.checkIn('serving-1'),
      actions.addAvailability(_draft, submission: SubmissionId()),
    ]);
    await _settle();
    expect(sent, isEmpty);

    restore.complete(_member);
    await responses;

    expect(sent, [
      'confirm serving-1 member-token',
      'leave serving-1 member-token',
      'check-in serving-1 member-token',
      'availability available member-token',
    ]);
  });

  test('a guest serving response sends nothing', () async {
    restore.complete(null);
    final actions = container.read(servingActionsProvider);

    for (final respond in <Future<void> Function()>[
      () => actions.confirm('serving-1'),
      () => actions.requestLeave('serving-1'),
      () => actions.checkIn('serving-1'),
      () => actions.addAvailability(_draft, submission: SubmissionId()),
    ]) {
      await expectLater(respond(), throwsA(isA<MemberSignInRequired>()));
    }
    expect(sent, isEmpty);
  });

  test('serving actions go as the member signed in when each runs', () async {
    restore.complete(_member);
    final actions = container.read(servingActionsProvider);
    await actions.confirm('serving-1');

    await switchTo(_otherMember);
    await actions.checkIn('serving-1');

    expect(sent, [
      'confirm serving-1 member-token',
      'check-in serving-1 other-token',
    ]);
  });
}

Future<void> _settle() async {
  for (var i = 0; i < 20; i += 1) {
    await Future<void>.delayed(Duration.zero);
  }
}

/// Records each write as `<action> <target> <access token>`; reads are not
/// used by these tests and fail them.
class _GroupRepository extends GroupRepository {
  _GroupRepository(this.sent);

  final List<String> sent;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);

  @override
  Future<void> applyToGroup(
    String groupId,
    MemberSession session, {
    String? note,
  }) async {
    sent.add('apply $groupId ${session.accessToken}');
  }

  @override
  Future<void> withdrawApplication(
    MinistryGroup group,
    MemberSession session,
  ) async {
    sent.add('withdraw ${group.id} ${session.accessToken}');
  }
}

class _CourseRepository implements CourseRepository {
  _CourseRepository(this.sent);

  final List<String> sent;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);

  @override
  Future<void> enroll(
    String courseId,
    MemberSession session, {
    String? note,
  }) async {
    sent.add('enroll $courseId ${session.accessToken}');
  }
}

class _ServingRepository implements ServingRepository {
  _ServingRepository(this.sent);

  final List<String> sent;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);

  @override
  Future<ServingAssignment> confirm(
    String assignmentId,
    MemberSession session,
  ) async {
    sent.add('confirm $assignmentId ${session.accessToken}');
    return _assignment;
  }

  @override
  Future<ServingAssignment> requestLeave(
    String assignmentId,
    MemberSession session,
  ) async {
    sent.add('leave $assignmentId ${session.accessToken}');
    return _assignment;
  }

  @override
  Future<ServingCheckIn> checkIn(
    String assignmentId,
    MemberSession session, {
    String note = '',
  }) async {
    sent.add('check-in $assignmentId ${session.accessToken}');
    return ServingCheckIn(
      id: 'check-in-1',
      assignmentId: assignmentId,
      status: ServingCheckInStatus.checkedIn,
      checkedInAt: DateTime.utc(2026, 1, 4, 8, 55),
      note: '',
    );
  }

  @override
  Future<ServingAvailability> createAvailability(
    ServingAvailabilityDraft draft,
    MemberSession session, {
    required String clientRequestId,
  }) async {
    sent.add('availability ${draft.status.name} ${session.accessToken}');
    return ServingAvailability(
      id: 'availability-1',
      startsAt: draft.startsAt,
      endsAt: draft.endsAt,
      status: draft.status,
      note: draft.note,
    );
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

const _otherMember = MemberSession(
  accessToken: 'other-token',
  member: MemberProfile(
    id: 'member-2',
    email: 'other@example.com',
    displayName: 'Other member',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);

const _group = MinistryGroup(
  id: 'group-1',
  name: 'Synthetic fellowship',
  description: 'Weekly fellowship.',
  meetingTime: 'Friday 7 PM',
  location: 'Room 201',
  leaderName: 'Leader',
  visibility: VisibilityLevel.members,
  status: MinistryGroupStatus.active,
  capacity: null,
  memberCount: 8,
  myApplicationId: 'application-1',
  myApplicationStatus: GroupApplicationStatus.submitted,
  myMembershipStatus: null,
);

final _draft = ServingAvailabilityDraft(
  startsAt: DateTime.utc(2026, 1, 4, 9),
  endsAt: DateTime.utc(2026, 1, 4, 12),
  status: ServingAvailabilityStatus.available,
);

final _assignment = ServingAssignment(
  id: 'serving-1',
  teamName: 'Hospitality',
  roleName: 'Usher',
  title: 'Sunday usher',
  startsAt: DateTime.utc(2026, 1, 4, 16),
  endsAt: null,
  location: 'Sanctuary',
  status: ServingAssignmentStatus.confirmed,
  note: '',
  responseNote: '',
);
