import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/current_member.dart';
import 'package:mbc_walkwith/core/identity/external_user_identity_repository.dart';
import 'package:mbc_walkwith/core/identity/member_scoped_value.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/settings/app_settings.dart';
import 'package:mbc_walkwith/core/settings/app_settings_repository.dart';
import 'package:mbc_walkwith/features/care/data/care_repository.dart';
import 'package:mbc_walkwith/features/care/domain/care_request.dart';
import 'package:mbc_walkwith/features/courses/data/course_repository.dart';
import 'package:mbc_walkwith/features/courses/domain/course_learning.dart';
import 'package:mbc_walkwith/features/groups/data/group_repository.dart';
import 'package:mbc_walkwith/features/groups/domain/ministry_group.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/presentation/life_courses_page.dart';
import 'package:mbc_walkwith/features/life/presentation/life_groups_page.dart';
import 'package:mbc_walkwith/features/life/presentation/life_prayer_page.dart';
import 'package:mbc_walkwith/features/life/presentation/life_serving_page.dart';
import 'package:mbc_walkwith/features/life/presentation/life_tab.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_dashboard_post_buckets.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_dashboard_tab_bar.dart';
import 'package:mbc_walkwith/features/prayer/data/prayer_repository.dart';
import 'package:mbc_walkwith/features/serving/data/serving_repository.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_assignment.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';
import 'member_switch_test_support.dart';

/// Life screens read the member's own data only while it is that member's:
/// after member A signs out and member B signs in, nothing member A had
/// shows while member B's data loads, and a refresh for the same member
/// keeps showing theirs.
void main() {
  test('a member-scoped value is unknown while it reloads for another '
      'member and after that fails; a refresh keeps it', () async {
    MemberSession? current = memberSwitchA;
    var memberBFails = false;
    final names = FutureProvider<List<String>>((ref) async {
      final session = await ref.watch(currentMemberProvider.future);
      if (session?.member.id == memberSwitchA.member.id) {
        return const ['A'];
      }
      if (memberBFails) {
        throw memberSwitchOffline;
      }
      return Completer<List<String>>().future;
    });
    final container = ProviderContainer(
      overrides: [memberSessionOverrideWith(() => current)],
      retry: (_, _) => null,
    );
    addTearDown(container.dispose);
    container.listen(names, (_, _) {});

    await container.read(names.future);
    expect(container.read(names).memberValue, ['A']);

    container.invalidate(names);
    expect(container.read(names).isRefreshing, isTrue);
    expect(container.read(names).memberValue, ['A']);
    await container.read(names.future);

    current = memberSwitchB;
    container.invalidate(memberSessionProvider);
    await container.pump();
    await Future<void>.delayed(Duration.zero);
    // Riverpod keeps member A's value while it reloads for member B.
    expect(container.read(names).value, ['A']);
    expect(container.read(names).memberValue, isNull);

    memberBFails = true;
    container.invalidate(names);
    await expectLater(
      container.read(names.future),
      throwsA(memberSwitchOffline),
    );
    expect(container.read(names).value, ['A']);
    expect(container.read(names).memberValue, isNull);
  });

  test('unread badges count only the member\'s own read state', () async {
    MemberSession? current = memberSwitchA;
    final posts = FutureProvider<List<LifePost>>((ref) async {
      final session = await ref.watch(currentMemberProvider.future);
      return session?.member.id == memberSwitchA.member.id
          ? [_unreadPost]
          : Completer<List<LifePost>>().future;
    });
    final container = ProviderContainer(
      overrides: [memberSessionOverrideWith(() => current)],
    );
    addTearDown(container.dispose);
    container.listen(posts, (_, _) {});
    await container.read(posts.future);
    int weekUnread() => LifeDashboardPostBuckets.fromFeeds(
      weekPostsAsync: container.read(posts),
      monthPostsAsync: const AsyncData([]),
      heroPostAsync: const AsyncData(null),
      showUnreadBadges: true,
    ).unreadCounts[LifeDashboardTab.week]!;
    expect(weekUnread(), 1);

    current = memberSwitchB;
    container.invalidate(memberSessionProvider);
    await container.pump();
    await Future<void>.delayed(Duration.zero);
    expect(container.read(posts).isReloading, isTrue);
    expect(weekUnread(), 0);
  });

  for (final screen in _screens) {
    testWidgets('${screen.name} shows nothing of member A\'s while member '
        'B\'s data loads', (tester) async {
      final accounts = MemberSwitch(screenCloses: true);
      await tester.pumpWidget(
        lifeTestApp(
          overrides: [accounts.sessionOverride, ..._repositories(accounts)],
          home: accounts.page(screen.home),
        ),
      );
      await tester.pumpAndSettle();
      for (final text in screen.memberAText) {
        expect(find.text(text), findsWidgets, reason: text);
      }

      await accounts.toMemberB(tester);
      expect(accounts.memberBRequests, isNotEmpty);
      for (final text in screen.memberAText) {
        expect(find.text(text), findsNothing, reason: text);
      }
    });
  }
}

/// The Life tab once the prayer page loaded the member's care requests,
/// which the hub then counts.
class _LifeTabAfterPrayerPage extends ConsumerWidget {
  const _LifeTabAfterPrayerPage();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.read(careRequestsProvider);
    return const LifeTab();
  }
}

class _Screen {
  const _Screen(this.name, this.home, this.memberAText);

  final String name;
  final Widget home;

  /// What the screen shows from member A's data.
  final List<String> memberAText;
}

const _screens = [
  _Screen('the groups page', LifeGroupsPage(), ['All (1)', 'My groups (1)']),
  _Screen('the courses page', LifeCoursesPage(), ['Course of member A']),
  _Screen('the serving page', LifeServingPage(), ['All (1)']),
  _Screen('the prayer page', LifePrayerPage(), ['Care (1)']),
  _Screen('the Life hub', _LifeTabAfterPrayerPage(), ['Care · 1']),
];

List<Override> _repositories(MemberSwitch accounts) => [
  appSettingsProvider.overrideWith((ref) async => AppSettings.defaults),
  lifeRepositoryProvider.overrideWithValue(FakeLifeRepository()),
  groupRepositoryProvider.overrideWithValue(_Groups(accounts)),
  courseRepositoryProvider.overrideWithValue(_Courses(accounts)),
  servingRepositoryProvider.overrideWithValue(_Serving(accounts)),
  careRepositoryProvider.overrideWithValue(_Care(accounts)),
  prayerRepositoryProvider.overrideWithValue(FakePrayerRepository()),
  externalUserIdProvider.overrideWith((ref) async => 'ext-test'),
];

class _Groups extends FakeGroupRepository {
  _Groups(this.accounts);

  final MemberSwitch accounts;

  @override
  Future<List<MinistryGroup>> getGroups(MemberSession? session) =>
      accounts.answer(
        session,
        'groups',
        forMemberA: [_group(GroupMembershipStatus.active)],
        forMemberB: [_group(null)],
      );
}

class _Courses extends FakeCourseRepository {
  _Courses(this.accounts);

  final MemberSwitch accounts;

  @override
  Future<List<CourseLearning>> getCourses(MemberSession? session) =>
      accounts.answer(
        session,
        'courses',
        forMemberA: [_course(CourseEnrollmentStatus.enrolled)],
        forMemberB: [_course(null)],
      );
}

class _Serving extends FakeServingRepository {
  _Serving(this.accounts);

  final MemberSwitch accounts;

  @override
  Future<List<ServingAssignment>> getAssignments(MemberSession session) =>
      accounts.answer(
        session,
        'serving',
        forMemberA: [lifeTestAssignment],
        forMemberB: const [],
      );
}

class _Care extends FakeCareRepository {
  _Care(this.accounts);

  final MemberSwitch accounts;

  @override
  Future<List<CareRequest>> fetchMine(MemberSession session) => accounts.answer(
    session,
    'care',
    forMemberA: [_careRequest],
    forMemberB: const [],
  );
}

MinistryGroup _group(GroupMembershipStatus? membership) => MinistryGroup(
  id: 'group-1',
  name: 'Friday Fellowship',
  description: '',
  meetingTime: '',
  location: '',
  leaderName: '',
  visibility: VisibilityLevel.members,
  status: MinistryGroupStatus.active,
  capacity: null,
  memberCount: 8,
  myApplicationId: null,
  myApplicationStatus: null,
  myMembershipStatus: membership,
);

CourseLearning _course(CourseEnrollmentStatus? enrollment) => CourseLearning(
  id: 'course-1',
  title: enrollment == null ? 'Foundations' : 'Course of member A',
  description: '',
  teacherName: '',
  location: '',
  scheduleText: '',
  visibility: VisibilityLevel.members,
  status: CourseStatus.inProgress,
  capacity: null,
  enrolledCount: 5,
  lessonCount: 4,
  myEnrollmentStatus: enrollment,
  myCompletedLessonCount: 0,
  lessons: const [],
);

final _careRequest = CareRequest(
  id: 'care-1',
  userId: memberSwitchA.member.id,
  memberDisplayName: 'member-a',
  memberEmail: 'a@example.com',
  title: 'Please call me',
  body: '',
  status: CareRequestStatus.submitted,
  privacyLevel: CarePrivacyLevel.pastoralOnly,
  assigneeName: '',
  nextFollowUpAt: null,
  createdAt: DateTime.utc(2026, 12, 1),
  updatedAt: DateTime.utc(2026, 12, 1),
);

final _unreadPost = LifePost(
  id: 'post-1',
  type: LifePostType.announcement,
  title: 'Announcement',
  body: '',
  meta: '',
  iconName: 'church',
  startsAt: DateTime.now(),
);
