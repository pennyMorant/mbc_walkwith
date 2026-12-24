import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/settings/app_settings.dart';
import 'package:mbc_walkwith/core/settings/app_settings_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/courses/data/course_repository.dart';
import 'package:mbc_walkwith/features/groups/data/group_repository.dart';
import 'package:mbc_walkwith/features/life/presentation/event_check_in_scan_page.dart';
import 'package:mbc_walkwith/features/mine/presentation/mine_tab.dart';
import 'package:mbc_walkwith/features/mine/presentation/my_courses_page.dart';
import 'package:mbc_walkwith/features/mine/presentation/my_groups_page.dart';
import 'package:mbc_walkwith/features/serving/data/serving_repository.dart';
import 'package:mbc_walkwith/features/serving/presentation/my_serving_page.dart';
import 'package:mbc_walkwith/features/serving/presentation/serving_assignment_detail_page.dart';
import 'package:mbc_walkwith/shared/widgets/app_loading_state.dart';
import 'package:mbc_walkwith/shared/widgets/session_restore_error_view.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';

/// Member-only screens show a failed session restore with a retry that
/// restores the session again, all through [SessionRestoreErrorView]. While
/// that restore runs they show loading, so the retry cannot be tapped again
/// and start the restore over.
void main() {
  for (final (name, home, retry, restoring) in [
    ('my serving', const MyServingPage(), _retry, _loading),
    (
      'serving detail',
      const ServingAssignmentDetailPage(assignmentId: 'assignment-1'),
      _retry,
      _loading,
    ),
    ('QR check-in', const EventCheckInScanPage(), _retry, _loading),
    ('my courses', const MyCoursesPage(), _retry, _loading),
    ('my groups', const MyGroupsPage(), _retry, _loading),
    ('the Mine tab', const MineTab(), _mineRetry, _mineRestoring),
  ]) {
    testWidgets('$name shows loading while a retried restore runs', (
      tester,
    ) async {
      SharedPreferences.setMockInitialValues({});
      final preferences = await SharedPreferences.getInstance();
      var restores = 0;
      final retried = Completer<MemberSession?>();
      await tester.pumpWidget(
        lifeTestApp(
          overrides: [
            memberSessionOverrideWith(() {
              restores += 1;
              if (restores == 1) {
                throw StateError('secure storage could not be read');
              }
              return retried.future;
            }),
            sharedPreferencesProvider.overrideWithValue(preferences),
            appSettingsProvider.overrideWith(
              (ref) async => AppSettings.defaults,
            ),
            servingRepositoryProvider.overrideWithValue(
              FakeServingRepository(assignments: [lifeTestAssignment]),
            ),
            groupRepositoryProvider.overrideWithValue(FakeGroupRepository()),
            courseRepositoryProvider.overrideWithValue(FakeCourseRepository()),
          ],
          home: home,
        ),
      );
      await tester.pumpAndSettle();
      // Every member-only screen says the sign-in failed, with one view.
      expect(find.byType(SessionRestoreErrorView), findsOneWidget);
      expect(find.text('Your sign-in could not be loaded'), findsOneWidget);
      expect(retry(), findsOneWidget);

      await tester.tap(retry());
      await tester.pump();
      await tester.pump();

      expect(retry(), findsNothing);
      expect(restoring(), findsOneWidget);
      expect(restores, 2);

      retried.complete(null);
      await tester.pumpAndSettle();

      expect(restores, 2);
      expect(retry(), findsNothing);
      expect(restoring(), findsNothing);
    });
  }
}

Finder _retry() => find.text('Retry');

Finder _loading() => find.byType(AppLoadingState);

/// The Mine tab's own cards have retries too; this is the sign-in card's.
Finder _mineRetry() => find.descendant(
  of: find.ancestor(
    of: find.text('Your sign-in could not be loaded'),
    matching: find.byType(Card),
  ),
  matching: find.text('Retry'),
);

Finder _mineRestoring() => find.byKey(const ValueKey('mine-session-restoring'));
