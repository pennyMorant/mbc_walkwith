import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:mbc_walkwith/app/app_routes.dart';
import 'package:mbc_walkwith/core/identity/external_user_identity_repository.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/courses/data/course_repository.dart';
import 'package:mbc_walkwith/features/groups/data/group_repository.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/domain/life_post_list_request.dart';
import 'package:mbc_walkwith/features/life/presentation/life_courses_page.dart';
import 'package:mbc_walkwith/features/life/presentation/life_groups_page.dart';
import 'package:mbc_walkwith/features/life/presentation/life_serving_page.dart';
import 'package:mbc_walkwith/features/life/presentation/my_event_registrations_page.dart';
import 'package:mbc_walkwith/features/serving/data/serving_repository.dart';
import 'package:mbc_walkwith/features/serving/presentation/my_serving_page.dart';
import 'package:mbc_walkwith/features/serving/presentation/serving_assignment_detail_page.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/shared/widgets/life_member_sign_in_card.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';

/// The shared sign-in card leaves where signing in happens to its caller;
/// every member-only screen sends a guest to Mine.
void main() {
  testWidgets('the card runs the sign-in its caller gives', (tester) async {
    var signIns = 0;
    await tester.pumpWidget(
      lifeTestApp(
        home: Scaffold(body: LifeMemberSignInCard(onSignIn: () => signIns++)),
      ),
    );

    await tester.tap(find.widgetWithText(FilledButton, 'Mine'));
    expect(signIns, 1);
  });

  testWidgets('my event registrations loads nothing for a guest', (
    tester,
  ) async {
    final repository = _CountingLifeRepository();
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          memberSessionOverride(null),
          lifeRepositoryProvider.overrideWithValue(repository),
        ],
        home: const MyEventRegistrationsPage(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byType(LifeMemberSignInCard), findsOneWidget);
    expect(repository.listReads, 0);
  });

  for (final screen in _guestScreens) {
    testWidgets('${screen.name} sends a guest to Mine to sign in', (
      tester,
    ) async {
      final router = GoRouter(
        initialLocation: '/screen',
        routes: [
          GoRoute(path: '/screen', builder: (_, _) => screen.page),
          GoRoute(
            path: '/mine',
            name: AppRouteNames.mine,
            builder: (_, _) => const Text('Mine screen'),
          ),
        ],
      );
      addTearDown(router.dispose);
      await tester.pumpWidget(
        ProviderScope(
          retry: (_, _) => null,
          overrides: [
            memberSessionOverride(null),
            externalUserIdProvider.overrideWith((ref) async => 'ext-test'),
            lifeRepositoryProvider.overrideWithValue(FakeLifeRepository()),
            groupRepositoryProvider.overrideWithValue(FakeGroupRepository()),
            courseRepositoryProvider.overrideWithValue(FakeCourseRepository()),
            servingRepositoryProvider.overrideWithValue(
              FakeServingRepository(),
            ),
          ],
          child: MaterialApp.router(
            locale: const Locale('en'),
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            supportedLocales: AppLocalizations.supportedLocales,
            routerConfig: router,
          ),
        ),
      );
      await tester.pumpAndSettle();

      final signIn = find.widgetWithText(FilledButton, 'Mine');
      await tester.ensureVisible(signIn);
      await tester.tap(signIn);
      await tester.pumpAndSettle();

      expect(find.text('Mine screen'), findsOneWidget);
    });
  }
}

class _CountingLifeRepository extends FakeLifeRepository {
  var listReads = 0;

  @override
  Future<List<LifePost>> getLifePosts({
    MemberSession? session,
    LifePostListRequest request = const LifePostListRequest(),
  }) {
    listReads++;
    return super.getLifePosts(session: session, request: request);
  }
}

class _GuestScreen {
  const _GuestScreen(this.name, this.page);

  final String name;
  final Widget page;
}

const _guestScreens = [
  _GuestScreen('the Life groups page', LifeGroupsPage()),
  _GuestScreen('the Life courses page', LifeCoursesPage()),
  _GuestScreen('the Life serving page', LifeServingPage()),
  _GuestScreen('my serving', MyServingPage()),
  _GuestScreen('my event registrations', MyEventRegistrationsPage()),
  _GuestScreen(
    'a serving assignment',
    ServingAssignmentDetailPage(assignmentId: 'assignment-1'),
  ),
];
