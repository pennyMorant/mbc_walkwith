import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/current_member.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/core/identity/member_scoped_value.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_providers.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';
import 'package:mbc_walkwith/features/study/presentation/widgets/study_top_bento.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'bible_translation_fixtures.dart';
import 'member_switch_test_support.dart';
import 'reading_plan_test_support.dart';

/// The Study home shows the member's own reading plan only while it is
/// theirs: after member A signs out and member B signs in, member A's plan
/// does not show while member B's plans load or after they fail.
void main() {
  for (final screenCloses in [false, true]) {
    testWidgets('member A\'s plan does not show for member B '
        '(screen ${screenCloses ? 'reopened' : 'open'})', (tester) async {
      final memberSwitch = MemberSwitch(screenCloses: screenCloses);
      await tester.pumpWidget(_app(memberSwitch));
      await tester.pumpAndSettle();
      expect(find.text('Walk with Jesus'), findsOneWidget);

      await memberSwitch.toMemberB(tester);

      expect(memberSwitch.memberBRequests, isNotEmpty);
      expect(find.text('Walk with Jesus'), findsNothing);

      memberSwitch.gate.complete();
      await tester.pumpAndSettle();
      expect(find.text('Walk with Jesus'), findsNothing);
      expect(find.text('Find plans'), findsOneWidget);
    });
  }
}

Widget _app(MemberSwitch memberSwitch) {
  return ProviderScope(
    retry: (_, _) => null,
    overrides: [
      noQueuedReadingPlanDays,
      memberSwitch.sessionOverride,
      activeReadingPlanAssignmentsProvider.overrideWith((ref) async {
        final session = await ref.watch(currentMemberProvider.future);
        return MemberScoped(
          localAccountKeyFor(session?.member.id),
          await memberSwitch.answer(
            session,
            'active plans',
            forMemberA: [_assignment],
            forMemberB: const <ReadingPlanAssignment>[],
          ),
        );
      }),
    ],
    child: MaterialApp(
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      theme: AppTheme.build(null, Brightness.light),
      home: memberSwitch.page(
        StudyTopBento(
          translation: testWebTranslation,
          // Not the loading skeleton, which keeps animating.
          progressAsync: AsyncValue.error(StateError('none'), StackTrace.empty),
          onOpenReader: (_, _, {restoreScrollOffset = false, verse}) {},
          onOpenSearch: () {},
          onOpenReadingPlans: () {},
        ),
      ),
    ),
  );
}

final _assignment = ReadingPlanAssignment(
  id: 'assignment_a',
  planId: 'plan_1',
  planTitle: 'Walk with Jesus',
  planDurationDays: 7,
  attemptNumber: 1,
  userType: ReadingPlanUserType.member,
  userId: 'member-a',
  sourceType: ReadingPlanAssignmentSourceType.self,
  sourceId: null,
  status: ReadingPlanAssignmentStatus.active,
  startedAt: DateTime.utc(2026, 1, 1),
  completedAt: null,
  endedAt: null,
  progress: const [],
  createdAt: DateTime.utc(2026, 1, 1),
  updatedAt: DateTime.utc(2026, 1, 1),
);
