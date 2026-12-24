import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/current_identity.dart';
import 'package:mbc_walkwith/core/identity/external_user_identity_repository.dart';
import 'package:mbc_walkwith/core/identity/member_scoped_value.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/care/application/care_requests_provider.dart';
import 'package:mbc_walkwith/features/care/data/care_repository.dart';
import 'package:mbc_walkwith/features/care/domain/care_request.dart';
import 'package:mbc_walkwith/features/courses/application/course_providers.dart';
import 'package:mbc_walkwith/features/courses/data/course_repository.dart';
import 'package:mbc_walkwith/features/courses/domain/course_learning.dart';
import 'package:mbc_walkwith/features/groups/application/group_providers.dart';
import 'package:mbc_walkwith/features/groups/data/group_repository.dart';
import 'package:mbc_walkwith/features/groups/domain/ministry_group.dart';
import 'package:mbc_walkwith/features/life/application/life_post_providers.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/domain/life_post_list_request.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_providers.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';

void main() {
  late Completer<MemberSession?> restore;
  late _Calls calls;
  late ProviderContainer container;
  late List<List<CareRequest>> careResults;

  setUp(() {
    restore = Completer<MemberSession?>();
    calls = _Calls();
    careResults = [];
    container = ProviderContainer.test(
      overrides: [
        memberSessionProvider.overrideWith(
          () => _ControlledSessionNotifier(restore.future),
        ),
        externalUserIdProvider.overrideWith((ref) async => 'ext-device'),
        groupRepositoryProvider.overrideWithValue(_GroupRepository(calls)),
        courseRepositoryProvider.overrideWithValue(_CourseRepository(calls)),
        lifeRepositoryProvider.overrideWithValue(_LifeRepository(calls)),
        careRepositoryProvider.overrideWithValue(_CareRepository(calls)),
        readingPlanRepositoryProvider.overrideWithValue(
          _ReadingPlanRepository(calls),
        ),
      ],
    );
    container.listen(ministryGroupsProvider, (_, _) {});
    container.listen(coursesProvider, (_, _) {});
    container.listen(myCoursesProvider, (_, _) {});
    container.listen(
      lifePostListProvider(const LifePostListRequest()),
      (_, _) {},
    );
    container.listen(publishedReadingPlansProvider, (_, _) {});
    container.listen<AsyncValue<MemberScoped<List<CareRequest>>>>(
      careRequestsProvider,
      (_, next) {
        if (next case AsyncData(:final value)) careResults.add(value.value);
      },
    );
  });

  _ControlledSessionNotifier session() =>
      container.read(memberSessionProvider.notifier)
          as _ControlledSessionNotifier;

  test('a guest loads public lists once, after the session restores', () async {
    await _settle();
    expect(
      calls.all,
      isEmpty,
      reason: 'nothing is requested while the stored session is restored',
    );

    restore.complete(null);
    await _settle();

    expect(calls.groups, [null]);
    expect(calls.courses, [null]);
    expect(calls.lifePosts, [null]);
    expect(calls.readingPlans, ['guest@ext-device']);
    expect(calls.myCourses, isEmpty);
    expect(calls.care, isEmpty);
    expect(careResults, [isEmpty]);
  });

  test(
    'a member is requested once, never first as a guest or as empty',
    () async {
      await _settle();
      expect(calls.all, isEmpty);
      expect(careResults, isEmpty);

      restore.complete(_memberA);
      await _settle();

      expect(calls.groups, ['token-a']);
      expect(calls.courses, ['token-a']);
      expect(calls.myCourses, ['token-a']);
      expect(calls.lifePosts, ['token-a']);
      expect(calls.care, ['token-a']);
      expect(calls.readingPlans, ['token-a@ext-device']);
      expect(careResults, [
        [_careRequest],
      ], reason: 'members never see an empty list before their own');
    },
  );

  test('a profile-only update does not fetch member data again', () async {
    restore.complete(_memberA);
    await _settle();
    final before = calls.all.length;

    session().adopt(_memberARenamed);
    await _settle();

    expect(
      container.read(memberSessionProvider).value?.member.displayName,
      'Renamed A',
    );
    expect(calls.all, hasLength(before));
    expect(careResults, hasLength(1));
    expect(
      (await container.read(currentIdentityProvider.future)).accessToken,
      'token-a',
    );
  });

  test('sign-out and sign-in fetch once each, as the new identity', () async {
    restore.complete(_memberA);
    await _settle();

    session().adopt(null);
    await _settle();

    expect(calls.groups, ['token-a', null]);
    expect(calls.courses, ['token-a', null]);
    expect(calls.lifePosts, ['token-a', null]);
    expect(calls.readingPlans, ['token-a@ext-device', 'guest@ext-device']);
    expect(calls.myCourses, ['token-a']);
    expect(calls.care, ['token-a']);
    expect(careResults.last, isEmpty);

    session().adopt(_memberB);
    await _settle();

    expect(calls.groups, ['token-a', null, 'token-b']);
    expect(calls.courses, ['token-a', null, 'token-b']);
    expect(calls.myCourses, ['token-a', 'token-b']);
    expect(calls.lifePosts, ['token-a', null, 'token-b']);
    expect(calls.care, ['token-a', 'token-b']);
    expect(calls.readingPlans.last, 'token-b@ext-device');
  });

  test('a failed session restore is an error, not a guest', () async {
    restore.completeError(StateError('secure storage unavailable'));
    await _settle();

    expect(calls.all, isEmpty);
    expect(container.read(ministryGroupsProvider).hasError, isTrue);
    expect(container.read(currentIdentityProvider).hasError, isTrue);
  });

  test('current identity combines account, device id and token', () async {
    restore.complete(null);
    final guest = await container.read(currentIdentityProvider.future);
    expect(guest.accountKey, 'guest');
    expect(guest.externalUserId, 'ext-device');
    expect(guest.accessToken, isNull);
    expect(guest.session, isNull);

    session().adopt(_memberA);
    await _settle();
    final member = await container.read(currentIdentityProvider.future);
    expect(member.accountKey, 'member:member-a');
    expect(member.accessToken, 'token-a');
    expect(member.session?.member.id, 'member-a');

    const renamed = CurrentIdentity(
      externalUserId: 'ext-device',
      session: _memberARenamed,
    );
    expect(member, renamed);
    expect(member.hashCode, renamed.hashCode);
    expect(
      member,
      isNot(
        const CurrentIdentity(externalUserId: 'ext-device', session: _memberB),
      ),
    );
    expect(
      member,
      isNot(
        const CurrentIdentity(externalUserId: 'ext-other', session: _memberA),
      ),
    );
  });
}

Future<void> _settle() async {
  for (var i = 0; i < 20; i += 1) {
    await Future<void>.delayed(Duration.zero);
  }
}

/// Stands in for the session owner: restore finishes when the test completes
/// it, and later changes land the way [MemberSessionNotifier] adopts them.
class _ControlledSessionNotifier extends MemberSessionNotifier {
  _ControlledSessionNotifier(this._restore);

  final Future<MemberSession?> _restore;

  @override
  FutureOr<MemberSession?> build() => _restore;

  void adopt(MemberSession? session) => state = AsyncData(session);
}

/// Access tokens each repository was called with; `null` is a guest.
class _Calls {
  final groups = <String?>[];
  final courses = <String?>[];
  final myCourses = <String?>[];
  final lifePosts = <String?>[];
  final care = <String?>[];
  final readingPlans = <String>[];

  List<Object?> get all => [
    ...groups,
    ...courses,
    ...myCourses,
    ...lifePosts,
    ...care,
    ...readingPlans,
  ];
}

class _GroupRepository implements GroupRepository {
  _GroupRepository(this.calls);

  final _Calls calls;

  @override
  Future<List<MinistryGroup>> getGroups(MemberSession? session) async {
    calls.groups.add(session?.accessToken);
    return const [];
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _CourseRepository implements CourseRepository {
  _CourseRepository(this.calls);

  final _Calls calls;

  @override
  Future<List<CourseLearning>> getCourses(MemberSession? session) async {
    calls.courses.add(session?.accessToken);
    return const [];
  }

  @override
  Future<List<CourseLearning>> getMyCourses(MemberSession session) async {
    calls.myCourses.add(session.accessToken);
    return const [];
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _LifeRepository implements LifeRepository {
  _LifeRepository(this.calls);

  final _Calls calls;

  @override
  Future<List<LifePost>> getLifePosts({
    MemberSession? session,
    LifePostListRequest request = const LifePostListRequest(),
  }) async {
    calls.lifePosts.add(session?.accessToken);
    return const [];
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _CareRepository implements CareRepository {
  _CareRepository(this.calls);

  final _Calls calls;

  @override
  Future<List<CareRequest>> fetchMine(MemberSession session) async {
    calls.care.add(session.accessToken);
    return [_careRequest];
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _ReadingPlanRepository implements ReadingPlanRepository {
  _ReadingPlanRepository(this.calls);

  final _Calls calls;

  @override
  Future<List<ReadingPlan>> listPublishedPlans(
    ReadingPlanIdentity identity,
  ) async {
    calls.readingPlans.add(
      '${identity.accessToken ?? 'guest'}@${identity.externalUserId}',
    );
    return const [];
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

final _careRequest = CareRequest(
  id: 'care-1',
  userId: 'member-a',
  memberDisplayName: 'Member A',
  memberEmail: 'a@example.com',
  title: 'Prayer for family',
  body: 'Synthetic request.',
  status: CareRequestStatus.submitted,
  privacyLevel: CarePrivacyLevel.pastoralOnly,
  assigneeName: '',
  nextFollowUpAt: null,
  createdAt: DateTime.utc(2026, 7, 13),
  updatedAt: DateTime.utc(2026, 7, 13),
);

const _memberA = MemberSession(
  accessToken: 'token-a',
  member: MemberProfile(
    id: 'member-a',
    email: 'a@example.com',
    displayName: 'Member A',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);

/// Member A after editing their display name: same token, same member.
const _memberARenamed = MemberSession(
  accessToken: 'token-a',
  member: MemberProfile(
    id: 'member-a',
    email: 'a@example.com',
    displayName: 'Renamed A',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);

const _memberB = MemberSession(
  accessToken: 'token-b',
  member: MemberProfile(
    id: 'member-b',
    email: 'b@example.com',
    displayName: 'Member B',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);
