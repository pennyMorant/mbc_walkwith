import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/widgets/reading_plan_assignment_card.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'reading_plan_test_support.dart';

void main() {
  testWidgets('reading plan statuses use localized labels', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [noQueuedReadingPlanDays],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: Scaffold(
            body: ReadingPlanAssignmentCard(
              assignment: _assignment(
                status: ReadingPlanAssignmentStatus.abandoned,
              ),
              onTap: () {},
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Ended'), findsOneWidget);
    expect(find.text('abandoned'), findsNothing);
  });

  testWidgets('busy reading plan card shows progress and disables actions', (
    tester,
  ) async {
    var tapCount = 0;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [noQueuedReadingPlanDays],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: Scaffold(
            body: ReadingPlanAssignmentCard(
              assignment: _assignment(
                status: ReadingPlanAssignmentStatus.active,
              ),
              busy: true,
              onTap: () => tapCount += 1,
              onPause: () {},
            ),
          ),
        ),
      ),
    );
    await tester.pump();

    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    expect(find.byType(PopupMenuButton), findsNothing);

    await tester.tap(find.text('Reading plan'));
    await tester.pump();
    expect(tapCount, 0);
  });
}

ReadingPlanAssignment _assignment({
  required ReadingPlanAssignmentStatus status,
}) {
  return ReadingPlanAssignment(
    id: 'assignment-1',
    planId: 'plan-1',
    planTitle: 'Reading plan',
    planDurationDays: 7,
    attemptNumber: 1,
    userType: ReadingPlanUserType.external,
    userId: 'ext-test',
    sourceType: ReadingPlanAssignmentSourceType.self,
    sourceId: null,
    status: status,
    startedAt: DateTime.utc(2026, 9, 1),
    completedAt: null,
    endedAt: null,
    progress: const [],
    createdAt: DateTime.utc(2026, 9, 1),
    updatedAt: DateTime.utc(2026, 9, 1),
  );
}
