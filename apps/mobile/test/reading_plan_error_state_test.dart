import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/member_scoped_value.dart';
import 'package:mbc_walkwith/features/mine/presentation/widgets/mine_reading_plan_card.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_providers.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/widgets/reading_plan_detail_sheet.dart';
import 'package:mbc_walkwith/features/study/presentation/widgets/study_top_bento.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'bible_translation_fixtures.dart';
import 'reading_plan_test_support.dart';

void main() {
  testWidgets('the Study home offers to find a plan when none is in '
      'progress, without reading published plans', (tester) async {
    var planReads = 0;
    await tester.pumpWidget(
      _localizedApp(
        overrides: [
          publishedReadingPlansProvider.overrideWith((ref) async {
            planReads += 1;
            return MemberScoped('guest', [_plan]);
          }),
          activeReadingPlanAssignmentsProvider.overrideWith((ref) async {
            return MemberScoped('guest', const []);
          }),
        ],
        child: _studyBento(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Find plans'), findsOneWidget);
    expect(find.text('Walk with Jesus'), findsNothing);
    expect(planReads, 0);
  });

  testWidgets('the Study home shows a personal plan in progress', (
    tester,
  ) async {
    await tester.pumpWidget(
      _localizedApp(
        overrides: [
          activeReadingPlanAssignmentsProvider.overrideWith(
            (ref) async => MemberScoped('guest', [_assignment()]),
          ),
        ],
        child: _studyBento(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Walk with Jesus'), findsOneWidget);
    expect(find.text('0%'), findsOneWidget);
    expect(find.text('Find plans'), findsNothing);
  });

  testWidgets('a paused plan stays off the Study home', (tester) async {
    await tester.pumpWidget(
      _localizedApp(
        overrides: [
          // The backend's active scope lists paused plans too.
          activeReadingPlanAssignmentsProvider.overrideWith(
            (ref) async => MemberScoped('guest', [
              _assignment(status: ReadingPlanAssignmentStatus.paused),
            ]),
          ),
        ],
        child: _studyBento(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Walk with Jesus'), findsNothing);
    expect(find.text('Find plans'), findsOneWidget);
  });

  testWidgets('the Study home keeps assignment failures visible', (
    tester,
  ) async {
    await tester.pumpWidget(
      _localizedApp(
        overrides: [
          activeReadingPlanAssignmentsProvider.overrideWith(
            (ref) async => throw const FormatException('Malformed assignment.'),
          ),
        ],
        child: _studyBento(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Reading plans failed to load'), findsOneWidget);
    expect(find.text('Retry'), findsOneWidget);
    expect(find.text('Find plans'), findsNothing);
  });

  testWidgets('plan detail does not expose actions when assignments fail', (
    tester,
  ) async {
    await tester.pumpWidget(
      _localizedApp(
        overrides: [
          activeReadingPlanAssignmentsProvider.overrideWith(
            (ref) async => throw const FormatException('Malformed assignment.'),
          ),
          readingPlanDaysProvider.overrideWith((ref, planId) async => [_day]),
        ],
        child: ReadingPlanDetailSheet(plan: _plan, onOpenSession: (_) {}),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Retry'), findsOneWidget);
    expect(find.text('Start'), findsNothing);
    expect(find.text('Read'), findsNothing);
    expect(find.text('Complete'), findsNothing);
  });

  testWidgets('mine card keeps assignment contract failures visible', (
    tester,
  ) async {
    await tester.pumpWidget(
      _localizedApp(
        overrides: [
          publishedReadingPlansProvider.overrideWith(
            (ref) async => MemberScoped('guest', [_plan]),
          ),
          myReadingPlanAssignmentsProvider.overrideWith(
            (ref) async => throw const FormatException('Malformed assignment.'),
          ),
        ],
        child: const MineReadingPlanCard(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Please refresh and try again.'), findsOneWidget);
    expect(find.text('Retry'), findsOneWidget);
    expect(
      find.text('Start a plan from the Bible tab to keep your progress here.'),
      findsNothing,
    );
    expect(find.text('Find plans'), findsNothing);
  });

  testWidgets('mine card keeps an entry when no personal plans exist', (
    tester,
  ) async {
    var planReads = 0;
    await tester.pumpWidget(
      _localizedApp(
        overrides: [
          publishedReadingPlansProvider.overrideWith((ref) async {
            planReads += 1;
            return MemberScoped('guest', [_plan]);
          }),
          myReadingPlanAssignmentsProvider.overrideWith(
            (ref) async => MemberScoped('guest', []),
          ),
        ],
        child: const MineReadingPlanCard(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('My reading plans'), findsOneWidget);
    expect(find.byType(Card), findsOneWidget);
    expect(find.text('Find plans'), findsOneWidget);
    expect(planReads, 0);
  });
}

/// The Study home's top cells, as the Study tab mounts them.
Widget _studyBento() {
  return StudyTopBento(
    translation: testWebTranslation,
    // Not the loading skeleton, which keeps animating.
    progressAsync: AsyncValue.error(StateError('none'), StackTrace.empty),
    onOpenReader: (_, _, {restoreScrollOffset = false, verse}) {},
    onOpenSearch: () {},
    onOpenReadingPlans: () {},
  );
}

Widget _localizedApp({
  required List<Override> overrides,
  required Widget child,
}) {
  return ProviderScope(
    retry: (_, _) => null,
    overrides: [noQueuedReadingPlanDays, ...overrides],
    child: MaterialApp(
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      theme: AppTheme.build(null, Brightness.light),
      home: Scaffold(body: child),
    ),
  );
}

final _plan = ReadingPlan(
  id: 'plan_1',
  title: 'Walk with Jesus',
  description: 'A seven-day reading plan.',
  status: ReadingPlanStatus.published,
  visibility: ReadingPlanVisibility.public,
  locale: 'en',
  durationDays: 7,
  createdAt: DateTime.utc(2026, 1, 1),
  updatedAt: DateTime.utc(2026, 1, 1),
);

final _day = ReadingPlanDay(
  id: 'day_1',
  planId: 'plan_1',
  dayNumber: 1,
  title: 'Follow Jesus',
  description: 'Read and reflect.',
  references: const [
    ScriptureReference(
      bookId: 'JHN',
      chapter: 1,
      startVerse: 35,
      endVerse: 42,
      referenceLabel: 'John 1:35-42',
    ),
  ],
  createdAt: DateTime.utc(2026, 1, 1),
  updatedAt: DateTime.utc(2026, 1, 1),
);

ReadingPlanAssignment _assignment({
  ReadingPlanAssignmentStatus status = ReadingPlanAssignmentStatus.active,
}) {
  return ReadingPlanAssignment(
    id: 'assignment_1',
    planId: _plan.id,
    planTitle: _plan.title,
    planDurationDays: _plan.durationDays,
    attemptNumber: 1,
    userType: ReadingPlanUserType.external,
    userId: 'ext_test',
    sourceType: ReadingPlanAssignmentSourceType.self,
    sourceId: null,
    status: status,
    startedAt: DateTime.utc(2026, 1, 1),
    completedAt: status == ReadingPlanAssignmentStatus.completed
        ? DateTime.utc(2026, 1, 7)
        : null,
    endedAt: status == ReadingPlanAssignmentStatus.completed
        ? DateTime.utc(2026, 1, 7)
        : null,
    progress: const [],
    createdAt: DateTime.utc(2026, 1, 1),
    updatedAt: DateTime.utc(2026, 1, 1),
  );
}
