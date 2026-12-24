import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/external_user_identity_repository.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/core/identity/member_scoped_value.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/settings/app_settings.dart';
import 'package:mbc_walkwith/core/settings/app_settings_repository.dart';
import 'package:mbc_walkwith/features/care/application/care_requests_provider.dart';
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
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/life/domain/life_post_list_request.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_sunday_hero_state_view.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';
import 'member_switch_test_support.dart';

/// What a failed pull says when it keeps the content on screen.
final _refreshFailedHint = lookupAppLocalizations(const Locale('en'))
    .refreshFailedShowingEarlierContent;

/// Life screens read the member's own data only while it is that member's:
/// after member A signs out and member B signs in, nothing member A had
/// shows while member B's data loads or after it fails, and a refresh that
/// fails for the same member (or guest) keeps showing theirs.
void main() {
  group('a member-scoped value', () {
    late _Names names;
    late ProviderContainer container;
    setUp(() {
      names = _Names();
      container = ProviderContainer(
        overrides: [memberSessionOverrideWith(() => names.current)],
        retry: (_, _) => null,
      );
      addTearDown(container.dispose);
      container.listen(names.provider, (_, _) {});
      container.listen(localAccountKeyProvider, (_, _) {});
    });
    AsyncValue<List<String>> shown() => container
        .read(names.provider)
        .memberStateFor(container.read(localAccountKeyProvider));

    test('stays the member\'s own through a refresh that fails', () async {
      await container.read(names.provider.future);
      expect(shown(), const AsyncData(['A']));

      names.failing = true;
      container.invalidate(names.provider);
      expect(container.read(names.provider).isRefreshing, isTrue);
      expect(shown(), const AsyncData(['A']));
      await expectLater(
        container.read(names.provider.future),
        throwsA(memberSwitchOffline),
      );

      expect(container.read(names.provider).hasError, isTrue);
      expect(shown(), const AsyncData(['A']));
      expect(
        container
            .read(names.provider)
            .memberValueFor(container.read(localAccountKeyProvider)),
        ['A'],
      );
    });

    test('shows nothing of member A\'s while member B\'s loads, nor after '
        'it fails', () async {
      await container.read(names.provider.future);

      names.current = memberSwitchB;
      container.invalidate(memberSessionProvider);
      await container.pump();
      await Future<void>.delayed(Duration.zero);
      // Riverpod keeps member A's value while it loads for member B.
      expect(container.read(names.provider).value?.value, ['A']);
      expect(shown(), isA<AsyncLoading<List<String>>>());

      names.failing = true;
      container.invalidate(names.provider);
      await expectLater(
        container.read(names.provider.future),
        throwsA(memberSwitchOffline),
      );
      expect(container.read(names.provider).value?.value, ['A']);
      expect(shown(), isA<AsyncError<List<String>>>());
      expect(shown().value, isNull);
    });

    test('shows nobody\'s while the account using the App changes', () async {
      await container.read(names.provider.future);
      final whileChanging = <AsyncValue<List<String>>>[];
      container.listen(localAccountKeyProvider, (_, account) {
        if (account.isLoading) {
          whileChanging.add(
            container.read(names.provider).memberStateFor(account),
          );
        }
      });

      names.current = memberSwitchB;
      container.invalidate(memberSessionProvider);
      await _settle();

      expect(whileChanging, isNotEmpty);
      for (final shownThen in whileChanging) {
        expect(shownThen, isA<AsyncLoading<List<String>>>());
      }
      expect(
        settledAccountKey(container.read(localAccountKeyProvider)),
        'member:member-b',
      );
      expect(shown(), isA<AsyncLoading<List<String>>>());
    });

    test('stays the guest\'s own through a refresh that fails', () async {
      names.current = null;
      container.invalidate(memberSessionProvider);
      await _settle();
      await container.read(names.provider.future);
      expect(shown(), const AsyncData(['guest']));

      names.failing = true;
      container.invalidate(names.provider);
      await expectLater(
        container.read(names.provider.future),
        throwsA(memberSwitchOffline),
      );

      expect(container.read(names.provider).hasError, isTrue);
      expect(shown(), const AsyncData(['guest']));
    });
  });

  test('unread badges count only the member\'s own read state', () async {
    MemberSession? current = memberSwitchA;
    final posts = FutureProvider<MemberScoped<List<LifePost>>>(
      (ref) => loadForCurrentMember(
        ref,
        (session) => session?.member.id == memberSwitchA.member.id
            ? Future.value([_unreadPost])
            : Completer<List<LifePost>>().future,
      ),
    );
    final container = ProviderContainer(
      overrides: [memberSessionOverrideWith(() => current)],
    );
    addTearDown(container.dispose);
    container.listen(posts, (_, _) {});
    container.listen(localAccountKeyProvider, (_, _) {});
    await container.read(posts.future);
    int weekUnread() => LifeDashboardPostBuckets.fromFeeds(
      weekPostsAsync: container
          .read(posts)
          .memberStateFor(container.read(localAccountKeyProvider)),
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

  testWidgets('a pull to refresh that fails keeps the member\'s groups on '
      'screen and says so', (tester) async {
    final groups = _OfflineAfterFirstGroups();
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          memberSessionOverride(lifeTestMember),
          appSettingsProvider.overrideWith((ref) async => AppSettings.defaults),
          lifeRepositoryProvider.overrideWithValue(FakeLifeRepository()),
          groupRepositoryProvider.overrideWithValue(groups),
          externalUserIdProvider.overrideWith((ref) async => 'ext-test'),
        ],
        home: const LifeGroupsPage(),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Friday Fellowship'), findsOneWidget);

    await tester.fling(
      find.byType(CustomScrollView),
      const Offset(0, 400),
      1000,
    );
    await tester.pumpAndSettle();

    expect(groups.loads, 2);
    expect(find.text('Friday Fellowship'), findsOneWidget);
    expect(find.text('My groups (1)'), findsOneWidget);
    expect(
      find.text('This section could not be loaded. Please try again.'),
      findsNothing,
    );
    expect(find.widgetWithText(SnackBar, _refreshFailedHint), findsOneWidget);
  });

  testWidgets('this week\'s bulletin shows once when the hero cannot load '
      'again', (tester) async {
    final life = _OfflineAfterFirstBulletin();
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(preferences),
          memberSessionOverride(lifeTestMember),
          appSettingsProvider.overrideWith((ref) async => AppSettings.defaults),
          lifeRepositoryProvider.overrideWithValue(life),
          groupRepositoryProvider.overrideWithValue(FakeGroupRepository()),
          courseRepositoryProvider.overrideWithValue(FakeCourseRepository()),
          servingRepositoryProvider.overrideWithValue(FakeServingRepository()),
          careRepositoryProvider.overrideWithValue(FakeCareRepository()),
          prayerRepositoryProvider.overrideWithValue(FakePrayerRepository()),
          externalUserIdProvider.overrideWith((ref) async => 'ext-test'),
        ],
        home: const LifeTab(),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text(_bulletin.title), findsOneWidget);

    // AppRefreshIndicator's guarded refresh, as a pull runs it.
    await tester
        .widget<RefreshIndicator>(find.byType(RefreshIndicator))
        .onRefresh();
    await tester.pumpAndSettle();

    expect(life.bulletinLoads, 2);
    // The hero keeps this week's bulletin, so the week list still leaves
    // it out: it shows once, never in neither place.
    expect(find.text(_bulletin.title), findsOneWidget);
    expect(
      find.descendant(
        of: find.byType(LifeSundayHeroStateView),
        matching: find.text(_bulletin.title),
      ),
      findsOneWidget,
    );
    expect(
      find.text('This section could not be loaded. Please try again.'),
      findsNothing,
    );
    expect(find.widgetWithText(SnackBar, _refreshFailedHint), findsOneWidget);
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

Future<void> _settle() async {
  for (var turn = 0; turn < 5; turn += 1) {
    await Future<void>.delayed(Duration.zero);
  }
}

/// Names for whoever uses the App: member A's at once, member B's never
/// (still loading) and the guest's at once; every load fails once [failing]
/// is set.
class _Names {
  MemberSession? current = memberSwitchA;
  var failing = false;

  late final provider = FutureProvider<MemberScoped<List<String>>>(
    (ref) => loadForCurrentMember(ref, (session) async {
      if (failing) {
        throw memberSwitchOffline;
      }
      if (session == null) {
        return const ['guest'];
      }
      if (session.member.id == memberSwitchA.member.id) {
        return const ['A'];
      }
      return Completer<List<String>>().future;
    }),
  );
}

/// The member's groups once; then the network is gone.
class _OfflineAfterFirstGroups extends FakeGroupRepository {
  var loads = 0;

  @override
  Future<List<MinistryGroup>> getGroups(MemberSession? session) async {
    loads += 1;
    if (loads > 1) {
      throw memberSwitchOffline;
    }
    return [_group(GroupMembershipStatus.active)];
  }
}

final _bulletin = LifePost(
  id: 'bulletin-1',
  type: LifePostType.weeklyBulletin,
  title: 'This week at church',
  body: '',
  meta: '',
  iconName: 'church',
  startsAt: DateTime.now(),
  isRead: true,
);

/// This week's posts, the bulletin among them; the bulletin request answers
/// once, then the network is gone.
class _OfflineAfterFirstBulletin extends FakeLifeRepository {
  _OfflineAfterFirstBulletin() : super(posts: [_bulletin]);

  var bulletinLoads = 0;

  @override
  Future<LifePost?> getLatestBulletin({
    MemberSession? session,
    required LifePostListRequest request,
  }) async {
    bulletinLoads += 1;
    if (bulletinLoads > 1) {
      throw memberSwitchOffline;
    }
    return _bulletin;
  }
}
