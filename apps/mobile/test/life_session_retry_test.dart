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
import 'package:mbc_walkwith/features/care/presentation/widgets/care_request_section.dart';
import 'package:mbc_walkwith/features/courses/data/course_repository.dart';
import 'package:mbc_walkwith/features/courses/presentation/course_detail_page.dart';
import 'package:mbc_walkwith/features/courses/presentation/widgets/course_learning_section.dart';
import 'package:mbc_walkwith/features/groups/data/group_repository.dart';
import 'package:mbc_walkwith/features/groups/presentation/group_detail_page.dart';
import 'package:mbc_walkwith/features/groups/presentation/widgets/ministry_group_section.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/data/my_event_registrations_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/presentation/life_courses_page.dart';
import 'package:mbc_walkwith/features/life/presentation/life_groups_page.dart';
import 'package:mbc_walkwith/features/life/presentation/life_post_detail_page.dart';
import 'package:mbc_walkwith/features/life/presentation/life_post_detail_sheet.dart';
import 'package:mbc_walkwith/features/life/presentation/life_prayer_page.dart';
import 'package:mbc_walkwith/features/life/presentation/life_serving_page.dart';
import 'package:mbc_walkwith/features/life/presentation/life_tab.dart';
import 'package:mbc_walkwith/features/life/presentation/my_event_registrations_page.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_dashboard_tab_bar.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_dashboard_tab_views.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_post_feed_sliver.dart';
import 'package:mbc_walkwith/features/life/presentation/widgets/life_sunday_hero_state_view.dart';
import 'package:mbc_walkwith/features/mine/presentation/widgets/mine_reading_plan_card.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_feed.dart';
import 'package:mbc_walkwith/features/prayer/application/prayer_request_providers.dart';
import 'package:mbc_walkwith/features/prayer/data/prayer_repository.dart';
import 'package:mbc_walkwith/features/prayer/presentation/widgets/prayer_request_section.dart';
import 'package:mbc_walkwith/features/reading_plans/data/mock_reading_plan_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_repository.dart';
import 'package:mbc_walkwith/features/serving/application/serving_providers.dart';
import 'package:mbc_walkwith/features/serving/data/serving_repository.dart';
import 'package:mbc_walkwith/features/serving/presentation/widgets/serving_assignment_section.dart';

import 'life_test_fakes.dart';

/// Life data waits on the session restore, public feeds included. When the
/// restore failed, reloading the data alone awaits the same failed restore
/// again, so every Life retry restores the session again first.
void main() {
  for (final screen in _screens) {
    for (final retry in screen.retries) {
      testWidgets('${screen.name}: ${retry.name} recovers a failed restore', (
        tester,
      ) async {
        final session = FlakySessionRestore();
        await tester.pumpWidget(
          lifeTestApp(
            overrides: [session.override, ..._repositories()],
            home: screen.home,
          ),
        );
        await tester.pumpAndSettle();
        await retry.open?.call(tester);
        expect(retry.button(), findsOneWidget);

        session.failing = false;
        await tester.tap(retry.button());
        await tester.pumpAndSettle();

        expect(session.restores, 2);
        expect(retry.button(), findsNothing);
      });
    }
  }

  for (final screen in _pullToRefreshScreens) {
    testWidgets('${screen.$1}: pull to refresh recovers a failed restore', (
      tester,
    ) async {
      final session = FlakySessionRestore();
      await tester.pumpWidget(
        lifeTestApp(
          overrides: [session.override, ..._repositories()],
          home: screen.$2,
        ),
      );
      await tester.pumpAndSettle();
      expect(session.restores, 1);
      expect(find.text('Retry'), findsWidgets);

      session.failing = false;
      // show() completes with the refresh, which needs frames: don't await.
      unawaited(
        tester
            .state<RefreshIndicatorState>(find.byType(RefreshIndicator).first)
            .show(),
      );
      await tester.pumpAndSettle();

      expect(session.restores, 2);
      expect(find.text('Retry'), findsNothing);
      expect(tester.takeException(), isNull);
    });
  }
}

const _pullToRefreshScreens = <(String, Widget)>[
  ('life tab', LifeTab()),
  ('groups page', LifeGroupsPage()),
  ('courses page', LifeCoursesPage()),
  ('serving page', LifeServingPage()),
  ('prayer page', LifePrayerPage()),
];

List<Override> _repositories() => [
  appSettingsProvider.overrideWith((ref) async => AppSettings.defaults),
  lifeRepositoryProvider.overrideWithValue(
    FakeLifeRepository(posts: [lifeEventPost()]),
  ),
  groupRepositoryProvider.overrideWithValue(
    FakeGroupRepository(groups: [lifeTestGroup()]),
  ),
  courseRepositoryProvider.overrideWithValue(
    FakeCourseRepository(courses: [lifeTestCourse]),
  ),
  servingRepositoryProvider.overrideWithValue(FakeServingRepository()),
  myEventRegistrationsRepositoryProvider.overrideWithValue(
    const _NoRegistrations(),
  ),
  careRepositoryProvider.overrideWithValue(FakeCareRepository()),
  prayerRepositoryProvider.overrideWithValue(FakePrayerRepository()),
  externalUserIdProvider.overrideWith((ref) async => 'ext-test'),
  readingPlanRepositoryProvider.overrideWithValue(MockReadingPlanRepository()),
];

class _NoRegistrations extends MyEventRegistrationsRepository {
  const _NoRegistrations();

  @override
  Future<List<LifePost>> getMyEventRegistrations(MemberSession session) async =>
      const [];
}

class _Screen {
  const _Screen(this.name, this.home, this.retries);

  final String name;
  final Widget home;
  final List<_Retry> retries;
}

class _Retry {
  const _Retry(this.name, this.button, {this.open});

  final String name;
  final Finder Function() button;
  final Future<void> Function(WidgetTester tester)? open;
}

Finder Function() _retryIn(Type section) =>
    () =>
        find.descendant(of: find.byType(section), matching: find.text('Retry'));

Finder _retry() => find.text('Retry');

final _screens = [
  _Screen('life tab', const LifeTab(), [
    _Retry('week feed', _retryIn(LifeWeekTabView)),
    _Retry('Sunday hero', _retryIn(LifeSundayHeroStateView)),
    _Retry(
      'events feed',
      _retryIn(LifeEventsTabView),
      open: (tester) async {
        await tester.tap(
          find.descendant(
            of: find.byType(LifeDashboardBentoTabBar),
            matching: find.text('Events'),
          ),
        );
        await tester.pumpAndSettle();
      },
    ),
  ]),
  const _Screen('life post detail', LifePostDetailPage(postId: 'event-1'), [
    _Retry('page', _retry),
  ]),
  const _Screen(
    'life post sheet',
    Scaffold(body: LifePostDetailSheet(postId: 'event-1')),
    [_Retry('sheet', _retry)],
  ),
  const _Screen('my event registrations', MyEventRegistrationsPage(), [
    _Retry('page', _retry),
  ]),
  const _Screen('group detail', GroupDetailPage(groupId: 'group-1'), [
    _Retry('page', _retry),
  ]),
  const _Screen('course detail', CourseDetailPage(courseId: 'course-1'), [
    _Retry('page', _retry),
  ]),
  _Screen('groups page', const LifeGroupsPage(), [
    _Retry('post feed', _retryIn(LifePostFeedSliver)),
    _Retry('group list', _retryIn(MinistryGroupSection)),
  ]),
  _Screen('courses page', const LifeCoursesPage(), [
    _Retry('post feed', _retryIn(LifePostFeedSliver)),
    _Retry('course list', _retryIn(CourseLearningSection)),
  ]),
  _Screen('serving page', const LifeServingPage(), [
    _Retry('post feed', _retryIn(LifePostFeedSliver)),
  ]),
  _Screen('prayer page', const LifePrayerPage(), [
    _Retry('post feed', _retryIn(LifePostFeedSliver)),
  ]),
  // Member sections stay on screen with the member's data while it reloads.
  _Screen(
    'serving section',
    _Watching(
      (ref) => ServingAssignmentSection(
        assignmentsAsync: _mine(ref, servingAssignmentsProvider),
      ),
    ),
    [_Retry('list', _retry)],
  ),
  _Screen(
    'care section',
    _Watching(
      (ref) =>
          CareRequestSection(requestsAsync: _mine(ref, careRequestsProvider)),
    ),
    [_Retry('list', _retry)],
  ),
  _Screen(
    'prayer section',
    _Watching(
      (ref) => PrayerRequestSection(
        feedAsync: const AsyncData(PrayerFeed.empty()),
        ownRequestsAsync: _mine(ref, memberPrayerRequestsProvider),
        memberSession: lifeTestMember,
      ),
    ),
    [_Retry('list', _retry)],
  ),
  const _Screen('mine reading plans', Scaffold(body: MineReadingPlanCard()), [
    _Retry('card', _retry),
  ]),
];

/// A section fed by the provider [section] watches, as its page feeds it.
/// [provider] as screens show it to the member using the App.
AsyncValue<T> _mine<T>(
  WidgetRef ref,
  FutureProvider<MemberScoped<T>> provider,
) => ref.watch(provider).memberStateFor(ref.watch(localAccountKeyProvider));

class _Watching extends ConsumerWidget {
  const _Watching(this.section);

  final Widget Function(WidgetRef ref) section;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(body: SingleChildScrollView(child: section(ref)));
  }
}
