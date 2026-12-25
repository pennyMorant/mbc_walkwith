import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/external_user_identity_repository.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/courses/application/course_providers.dart';
import 'package:mbc_walkwith/features/courses/data/course_repository.dart';
import 'package:mbc_walkwith/features/courses/domain/course_learning.dart';
import 'package:mbc_walkwith/features/courses/presentation/course_detail_page.dart';
import 'package:mbc_walkwith/features/groups/application/group_providers.dart';
import 'package:mbc_walkwith/features/groups/data/group_repository.dart';
import 'package:mbc_walkwith/features/groups/domain/ministry_group.dart';
import 'package:mbc_walkwith/features/groups/presentation/group_detail_page.dart';
import 'package:mbc_walkwith/features/life/application/life_post_providers.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/presentation/life_post_detail_page.dart';
import 'package:mbc_walkwith/features/mine/presentation/widgets/mine_reading_plan_card.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_providers.dart';
import 'package:mbc_walkwith/features/reading_plans/data/mock_reading_plan_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/my_reading_plans_page.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/widgets/reading_plan_catalog_sheet.dart';
import 'package:mbc_walkwith/features/serving/application/serving_providers.dart';
import 'package:mbc_walkwith/features/serving/data/serving_repository.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_assignment.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_availability.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_check_in.dart';
import 'package:mbc_walkwith/features/serving/presentation/my_serving_page.dart';
import 'package:mbc_walkwith/features/serving/presentation/serving_assignment_detail_page.dart';
import 'package:mbc_walkwith/features/study/presentation/widgets/study_top_bento.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'bible_translation_fixtures.dart';
import 'life_test_fakes.dart';
import 'member_switch_test_support.dart';
import 'reading_plan_test_support.dart';

/// Screens that load a member's data keep it through a refresh that fails,
/// and never show it to the next account: not while that account's own data
/// loads, and not after it fails.
void main() {
  for (final screen in _screens) {
    testWidgets('${screen.name} keeps its content when a refresh fails', (
      tester,
    ) async {
      final server = _Server(MemberSwitch());
      final container = await _open(tester, server, screen);
      expect(find.text(screen.content), findsWidgets);

      server.offline = true;
      for (final provider in screen.providers) {
        container.invalidate(provider);
      }
      await tester.pumpAndSettle();

      expect(server.refused, isPositive);
      expect(find.text(screen.content), findsWidgets);
      expect(find.text('Retry'), findsNothing);
    });

    for (final screenCloses in [false, true]) {
      testWidgets('${screen.name} shows the next member nothing of the last '
          'one (screen ${screenCloses ? 'reopened' : 'open'})', (tester) async {
        final accounts = MemberSwitch(screenCloses: screenCloses);
        final server = _Server(accounts);
        await _open(tester, server, screen);

        await accounts.toMemberB(tester);
        // A reopened page starts on its first tab.
        await screen.show(tester, settle: false);
        expect(accounts.memberBRequests, isNotEmpty);
        expect(find.text(screen.content), findsNothing);

        accounts.gate.completeError(memberSwitchOffline);
        await tester.pumpAndSettle();
        expect(find.text(screen.content), findsNothing);
      });
    }
  }
}

class _Screen {
  const _Screen(
    this.name,
    this.content,
    this.widget,
    this.providers, {
    this.tab,
  });

  final String name;

  /// A text only member A's data shows.
  final String content;
  final Widget widget;
  final List<ProviderOrFamily> providers;
  final String? tab;

  Future<void> show(WidgetTester tester, {bool settle = true}) async {
    if (tab case final tab? when find.text(tab).evaluate().isNotEmpty) {
      await tester.tap(find.text(tab));
    }
    if (settle) {
      await tester.pumpAndSettle();
      return;
    }
    for (var frame = 0; frame < 10; frame++) {
      await tester.pump(const Duration(milliseconds: 50));
    }
  }
}

final _screens = [
  _Screen(
    'the course page',
    'Foundations',
    const CourseDetailPage(courseId: 'course-1'),
    [courseByIdProvider],
  ),
  _Screen(
    'the group page',
    'Friday Fellowship',
    const GroupDetailPage(groupId: 'group-1'),
    [ministryGroupByIdProvider, groupMaterialAssignmentsProvider],
  ),
  _Screen(
    'the Life post page',
    'Church picnic',
    const LifePostDetailPage(postId: 'event-1'),
    [lifePostByIdProvider],
  ),
  _Screen(
    'the serving assignment page',
    'Sunday worship usher',
    const ServingAssignmentDetailPage(assignmentId: 'assignment-1'),
    [servingAssignmentsProvider, servingCheckInsProvider],
  ),
  _Screen(
    'the serving availability tab',
    'Away with family',
    const MyServingPage(),
    [servingAvailabilityProvider],
    tab: 'Availability',
  ),
  _Screen('my reading plans', 'Active plan', const MyReadingPlansPage(), [
    activeReadingPlanAssignmentsProvider,
  ]),
  _Screen('the reading plan history', 'Past plan', const MyReadingPlansPage(), [
    readingPlanHistoryProvider,
  ], tab: 'History'),
  _Screen(
    'the plan catalog',
    'Open plan',
    ReadingPlanCatalogSheet(onOpenPlan: (_) {}),
    [publishedReadingPlansProvider, activeReadingPlanAssignmentsProvider],
  ),
  _Screen('the Mine plan card', 'Active plan', const MineReadingPlanCard(), [
    myReadingPlanAssignmentsProvider,
  ]),
  _Screen(
    'the Study plan tile',
    'Active plan',
    StudyTopBento(
      translation: testWebTranslation,
      // Not the loading skeleton, which keeps animating.
      progressAsync: AsyncValue.error(StateError('none'), StackTrace.empty),
      onOpenReader: (_, _, {bool restoreScrollOffset = false, int? verse}) {},
      onOpenSearch: () {},
      onOpenReadingPlans: () {},
    ),
    [activeReadingPlanAssignmentsProvider],
  ),
];

Future<ProviderContainer> _open(
  WidgetTester tester,
  _Server server,
  _Screen screen,
) async {
  SharedPreferences.setMockInitialValues({});
  final preferences = await SharedPreferences.getInstance();
  await tester.pumpWidget(
    lifeTestApp(
      overrides: [
        noQueuedReadingPlanDays,
        sharedPreferencesProvider.overrideWithValue(preferences),
        externalUserIdProvider.overrideWith((ref) async => 'ext-test'),
        server.accounts.sessionOverride,
        courseRepositoryProvider.overrideWithValue(_Courses(server)),
        groupRepositoryProvider.overrideWithValue(_Groups(server)),
        lifeRepositoryProvider.overrideWithValue(_Life(server)),
        servingRepositoryProvider.overrideWithValue(_Serving(server)),
        readingPlanRepositoryProvider.overrideWithValue(_Plans(server)),
      ],
      home: server.accounts.page(screen.widget),
    ),
  );
  await tester.pumpAndSettle();
  await screen.show(tester);
  return ProviderScope.containerOf(tester.element(find.byType(Scaffold).first));
}

/// The backend: member A has data, the guest and member B do not.
class _Server {
  _Server(this.accounts);

  final MemberSwitch accounts;
  bool offline = false;

  /// Reads refused while [offline].
  int refused = 0;

  Future<T> read<T>(
    MemberSession? session, {
    required T forMemberA,
    required T forOthers,
  }) {
    if (offline) {
      refused += 1;
      return Future.error(memberSwitchOffline);
    }
    return accounts.answer(
      session,
      '$T',
      forMemberA: forMemberA,
      forMemberB: forOthers,
    );
  }

  /// Something only member A may open: others are refused.
  Future<T> open<T extends Object>(MemberSession? session, T value) async =>
      await read<T?>(session, forMemberA: value, forOthers: null) ??
      (throw memberSwitchOffline);
}

class _Courses extends FakeCourseRepository {
  _Courses(this.server);

  final _Server server;

  @override
  Future<CourseLearning> getCourse(String courseId, MemberSession? session) =>
      server.open(session, lifeTestCourse);
}

class _Groups extends FakeGroupRepository {
  _Groups(this.server);

  final _Server server;

  @override
  Future<MinistryGroup> getGroup(String groupId, MemberSession? session) =>
      server.open(session, lifeTestGroup());
}

class _Life extends FakeLifeRepository {
  _Life(this.server);

  final _Server server;

  @override
  Future<LifePost?> getLifePostById(String postId, {MemberSession? session}) =>
      server.read(session, forMemberA: lifeEventPost(), forOthers: null);
}

class _Serving extends FakeServingRepository {
  _Serving(this.server);

  final _Server server;

  @override
  Future<List<ServingAssignment>> getAssignments(MemberSession session) =>
      server.read(
        session,
        forMemberA: [lifeTestAssignment],
        forOthers: const [],
      );

  @override
  Future<List<ServingCheckIn>> getCheckIns(MemberSession session) =>
      server.read(session, forMemberA: const [], forOthers: const []);

  @override
  Future<List<ServingAvailability>> getAvailability(MemberSession session) =>
      server.read(session, forMemberA: [_availability], forOthers: const []);
}

class _Plans extends MockReadingPlanRepository {
  _Plans(this.server);

  final _Server server;

  @override
  Future<List<ReadingPlan>> listPublishedPlans(ReadingPlanIdentity identity) =>
      server.read(
        identity.session,
        forMemberA: [_openPlan],
        forOthers: const [],
      );

  @override
  Future<ReadingPlanAssignmentPage> listMyAssignments(
    ReadingPlanIdentity identity, {
    ReadingPlanAssignmentScope scope = ReadingPlanAssignmentScope.all,
    int limit = 20,
    String? cursor,
  }) => server.read(
    identity.session,
    forMemberA: ReadingPlanAssignmentPage(
      items: [
        scope == ReadingPlanAssignmentScope.history
            ? _assignment('Past plan', ReadingPlanAssignmentStatus.completed)
            : _assignment('Active plan', ReadingPlanAssignmentStatus.active),
      ],
    ),
    forOthers: const ReadingPlanAssignmentPage(items: []),
  );
}

final _date = DateTime.utc(2026, 9);

final _openPlan = ReadingPlan(
  id: 'open',
  title: 'Open plan',
  description: '',
  status: ReadingPlanStatus.published,
  visibility: ReadingPlanVisibility.members,
  locale: 'en',
  durationDays: 7,
  createdAt: _date,
  updatedAt: _date,
);

ReadingPlanAssignment _assignment(
  String title,
  ReadingPlanAssignmentStatus status,
) => ReadingPlanAssignment(
  id: 'assignment-$title',
  planId: 'plan-$title',
  planTitle: title,
  planDurationDays: 7,
  attemptNumber: 1,
  userType: ReadingPlanUserType.member,
  userId: 'member-a',
  sourceType: ReadingPlanAssignmentSourceType.self,
  sourceId: null,
  status: status,
  startedAt: _date,
  completedAt: null,
  endedAt: null,
  progress: const [],
  createdAt: _date,
  updatedAt: _date,
);

final _availability = ServingAvailability(
  id: 'availability-1',
  startsAt: _date,
  endsAt: _date.add(const Duration(hours: 2)),
  status: ServingAvailabilityStatus.unavailable,
  note: 'Away with family',
);
