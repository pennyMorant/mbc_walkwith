import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_scoped_value.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_actions.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_providers.dart';
import 'package:mbc_walkwith/features/reading_plans/data/mock_reading_plan_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_checkin_queue.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/widgets/reading_plan_detail_sheet.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';
import 'reading_plan_test_support.dart';

void main() {
  testWidgets('reading plan detail scrolls long content at large text', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 480);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(preferences),
          activeReadingPlanAssignmentsProvider.overrideWith(
            (ref) async => MemberScoped('guest', [_assignment]),
          ),
          readingPlanDaysProvider.overrideWith((ref, planId) async => [_day]),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context)
                .copyWith(textScaler: const TextScaler.linear(2)),
            child: child!,
          ),
          home: Scaffold(
            body: ReadingPlanDetailSheet(plan: _plan, onOpenSession: (_) {}),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    await tester.scrollUntilVisible(
      find.text('Read'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.pumpAndSettle();
    expect(find.text('Read'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a check-in whose response breaks the contract is shown and '
      'reported, not saved offline', (tester) async {
    final (container, reporter) = await _completeDayFailing(
      tester,
      const FormatException('status has an unsupported value.'),
    );

    expect(
      find.text('Could not update the reading plan. Please try again.'),
      findsOneWidget,
    );
    expect(
      container.read(readingPlanCheckinQueueProvider).pendingEntries(),
      isEmpty,
    );
    expect(
      reporter.recentReports.single.context,
      'completing a reading plan day',
    );
    expect(reporter.recentReports.single.errorType, 'FormatException');
  });

  testWidgets('a check-in for a plan that no longer takes them says so '
      'instead of asking to try again', (tester) async {
    final (container, reporter) = await _completeDayFailing(
      tester,
      const ApiError(
        message: 'Reading plan progress is not open for updates.',
        statusCode: 409,
        code: 'reading_plan_progress_closed',
        category: ApiErrorCategory.stateConflict,
        retryable: false,
        evidence: {'assignmentStatus': 'paused'},
        nextAction: 'refresh',
      ),
    );

    expect(
      find.text(
        "This plan isn't taking check-ins right now. Your plans now show its "
        'latest status.',
      ),
      findsOneWidget,
    );
    expect(find.textContaining('Please try again'), findsNothing);
    expect(
      container.read(readingPlanCheckinQueueProvider).pendingEntries(),
      isEmpty,
    );
    expect(reporter.recentReports, isEmpty);
  });

  testWidgets('checking in the last day shows the plan completed, not a new '
      'start', (tester) async {
    // Six of seven days are done; the server completes the plan with the
    // seventh and moves it from the open plans to the history.
    var active = [_withDaysDone(6, status: ReadingPlanAssignmentStatus.active)];
    var history = <ReadingPlanAssignment>[];
    final container = ProviderContainer.test(
      overrides: [
        noQueuedReadingPlanDays,
        activeReadingPlanAssignmentsProvider.overrideWith(
          (ref) async => MemberScoped('guest', active),
        ),
        readingPlanHistoryProvider.overrideWith(
          (ref) async =>
              MemberScoped('guest', ReadingPlanAssignmentPage(items: history)),
        ),
        readingPlanDaysProvider.overrideWith((ref, planId) async => _weekDays),
      ],
    );

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: Scaffold(
            body: ReadingPlanDetailSheet(plan: _plan, onOpenSession: (_) {}),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('6/7 completed'), findsOneWidget);
    expect(find.text('Start'), findsNothing);

    active = [];
    history = [_withDaysDone(7, status: ReadingPlanAssignmentStatus.completed)];
    container.read(readingPlanActionsProvider).refreshAssignments();
    await tester.pumpAndSettle();

    expect(find.text('7/7 completed'), findsOneWidget);
    expect(find.text('Start'), findsNothing);
    expect(find.text('Mark complete'), findsNothing);
  });
}

/// Opens the detail sheet with a repository whose check-ins fail with
/// [error], and marks the day complete.
Future<(ProviderContainer, LocalAppErrorReporter)> _completeDayFailing(
  WidgetTester tester,
  Object error,
) async {
  SharedPreferences.setMockInitialValues({'external_user_id': 'ext-test'});
  final preferences = await SharedPreferences.getInstance();
  final reporter = LocalAppErrorReporter(logToConsole: false);
  final container = ProviderContainer.test(
    overrides: [
      memberSessionOverride(null),
      sharedPreferencesProvider.overrideWithValue(preferences),
      appErrorReporterProvider.overrideWithValue(reporter),
      readingPlanRepositoryProvider.overrideWithValue(
        _FailingProgressRepository(error),
      ),
      activeReadingPlanAssignmentsProvider.overrideWith(
        (ref) async => MemberScoped('guest', [_assignment]),
      ),
      readingPlanDaysProvider.overrideWith((ref, planId) async => [_day]),
    ],
  );

  await tester.pumpWidget(
    UncontrolledProviderScope(
      container: container,
      child: MaterialApp(
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        theme: AppTheme.build(null, Brightness.light),
        home: Scaffold(
          body: ReadingPlanDetailSheet(plan: _plan, onOpenSession: (_) {}),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
  await tester.tap(find.text('Mark complete'));
  await tester.pumpAndSettle();
  return (container, reporter);
}

/// Answers every check-in with [error].
class _FailingProgressRepository extends MockReadingPlanRepository {
  _FailingProgressRepository(this.error);

  final Object error;

  @override
  Future<ReadingPlanDayProgress> updateDayProgress({
    required String assignmentId,
    required String dayId,
    required ReadingPlanDayProgressStatus status,
    required ReadingPlanIdentity identity,
    String note = '',
  }) async {
    throw error;
  }
}

final _plan = ReadingPlan(
  id: 'plan-1',
  title: 'Walking faithfully with Jesus through every season of life',
  description:
      'A carefully prepared reading plan with enough detail to wrap across '
      'several lines when the reader uses a larger accessibility font size.',
  status: ReadingPlanStatus.published,
  visibility: ReadingPlanVisibility.public,
  locale: 'en',
  durationDays: 7,
  createdAt: DateTime.utc(2026, 9, 1),
  updatedAt: DateTime.utc(2026, 9, 1),
);

final _assignment = ReadingPlanAssignment(
  id: 'assignment-1',
  planId: _plan.id,
  planTitle: _plan.title,
  planDurationDays: _plan.durationDays,
  attemptNumber: 1,
  userType: ReadingPlanUserType.external,
  userId: 'ext-test',
  sourceType: ReadingPlanAssignmentSourceType.self,
  sourceId: null,
  status: ReadingPlanAssignmentStatus.active,
  startedAt: DateTime.utc(2026, 9, 1),
  completedAt: null,
  endedAt: null,
  progress: const [],
  createdAt: DateTime.utc(2026, 9, 1),
  updatedAt: DateTime.utc(2026, 9, 1),
);

final _day = ReadingPlanDay(
  id: 'day-1',
  planId: _plan.id,
  dayNumber: 1,
  title: 'The Word became flesh',
  description: 'Read and reflect on the opening witness of John.',
  references: const [
    ScriptureReference(
      bookId: 'JHN',
      chapter: 1,
      startVerse: 1,
      endVerse: 5,
      referenceLabel: 'John 1:1-5',
    ),
  ],
  createdAt: DateTime.utc(2026, 9, 1),
  updatedAt: DateTime.utc(2026, 9, 1),
);

final _weekDays = [
  for (var number = 1; number <= 7; number += 1)
    ReadingPlanDay(
      id: 'week-day-$number',
      planId: _plan.id,
      dayNumber: number,
      title: 'Day $number',
      description: '',
      references: [
        ScriptureReference(
          bookId: 'JHN',
          chapter: number,
          startVerse: 1,
          endVerse: 5,
          referenceLabel: 'John $number:1-5',
        ),
      ],
      createdAt: DateTime.utc(2026, 9, 1),
      updatedAt: DateTime.utc(2026, 9, 1),
    ),
];

/// [_assignment] with its first [count] days of [_weekDays] completed.
ReadingPlanAssignment _withDaysDone(
  int count, {
  required ReadingPlanAssignmentStatus status,
}) {
  final completed = status == ReadingPlanAssignmentStatus.completed;
  return ReadingPlanAssignment(
    id: _assignment.id,
    planId: _plan.id,
    planTitle: _plan.title,
    planDurationDays: _plan.durationDays,
    attemptNumber: 1,
    userType: ReadingPlanUserType.external,
    userId: 'ext-test',
    sourceType: ReadingPlanAssignmentSourceType.self,
    sourceId: null,
    status: status,
    startedAt: DateTime.utc(2026, 9, 1),
    completedAt: completed ? DateTime.utc(2026, 9, 7) : null,
    endedAt: completed ? DateTime.utc(2026, 9, 7) : null,
    progress: [
      for (final day in _weekDays.take(count))
        ReadingPlanDayProgress(
          id: 'progress-${day.id}',
          assignmentId: _assignment.id,
          dayId: day.id,
          status: ReadingPlanDayProgressStatus.completed,
          note: '',
          completedAt: DateTime.utc(2026, 9, day.dayNumber),
          updatedAt: DateTime.utc(2026, 9, day.dayNumber),
        ),
    ],
    createdAt: DateTime.utc(2026, 9, 1),
    updatedAt: DateTime.utc(2026, 9, 1),
  );
}
