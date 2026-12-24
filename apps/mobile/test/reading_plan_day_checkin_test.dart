import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_scoped_value.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_providers.dart';
import 'package:mbc_walkwith/features/reading_plans/data/mock_reading_plan_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_checkin_queue.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan_session.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/widgets/reading_plan_day_banner.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/widgets/reading_plan_detail_sheet.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';

/// A day is checked in from the plan detail sheet or from the Bible
/// reader's plan banner. Both tell the member the same and report the same.
void main() {
  for (final entry in _EntryPoint.values) {
    group('from the ${entry.label}', () {
      testWidgets('a day the server records shows no message', (tester) async {
        final (container, reporter) = await _checkIn(tester, entry);

        expect(find.byType(SnackBar), findsNothing);
        expect(_queued(container), isEmpty);
        expect(reporter.recentReports, isEmpty);
      });

      testWidgets('a day that cannot be sent says it is saved offline', (
        tester,
      ) async {
        final (container, reporter) = await _checkIn(
          tester,
          entry,
          error: const ApiError(
            message: 'Connection failed',
            code: 'network_request_failed',
            category: ApiErrorCategory.network,
            retryable: true,
          ),
        );

        expect(
          find.text("Saved offline. It will sync when you're back online."),
          findsOneWidget,
        );
        expect(_queued(container), ['day-1']);
        expect(reporter.recentReports, isEmpty);
      });

      testWidgets('a response that breaks the contract is shown and reported '
          'as completing a day', (tester) async {
        final (container, reporter) = await _checkIn(
          tester,
          entry,
          error: const FormatException('status has an unsupported value.'),
        );

        expect(
          find.text('Could not update the reading plan. Please try again.'),
          findsOneWidget,
        );
        expect(_queued(container), isEmpty);
        expect(reporter.recentReports, hasLength(1));
        expect(
          reporter.recentReports.single.context,
          'completing a reading plan day',
        );
      });

      testWidgets('a plan that takes no check-ins says so and is not '
          'reported', (tester) async {
        final (container, reporter) = await _checkIn(
          tester,
          entry,
          error: const ApiError(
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
            "This plan isn't taking check-ins right now. Your plans now show "
            'its latest status.',
          ),
          findsOneWidget,
        );
        expect(_queued(container), isEmpty);
        expect(reporter.recentReports, isEmpty);
      });
    });
  }
}

enum _EntryPoint {
  detailSheet('plan detail sheet', 'Mark complete'),
  readerBanner('Bible reader banner', 'Complete today');

  const _EntryPoint(this.label, this.action);

  final String label;

  /// The button that checks the day in.
  final String action;

  /// The screen's body: the sheet, or the reader with its banner on top.
  Widget build() {
    return switch (this) {
      _EntryPoint.detailSheet => ReadingPlanDetailSheet(
        plan: _plan,
        onOpenSession: (_) {},
      ),
      _EntryPoint.readerBanner => Column(
        children: [
          ReadingPlanDayBanner(
            title: _plan.title,
            session: _session,
            onBackToPlan: () {},
            onNextReference: () {},
          ),
        ],
      ),
    };
  }
}

/// Shows [entry] for an active assignment whose check-ins fail with
/// [error], or succeed without one, and checks day 1 in.
Future<(ProviderContainer, LocalAppErrorReporter)> _checkIn(
  WidgetTester tester,
  _EntryPoint entry, {
  Object? error,
}) async {
  SharedPreferences.setMockInitialValues({'external_user_id': 'ext-test'});
  final preferences = await SharedPreferences.getInstance();
  final reporter = LocalAppErrorReporter(logToConsole: false);
  final container = ProviderContainer.test(
    overrides: [
      memberSessionOverride(null),
      sharedPreferencesProvider.overrideWithValue(preferences),
      appErrorReporterProvider.overrideWithValue(reporter),
      readingPlanRepositoryProvider.overrideWithValue(
        _CheckinRepository(error),
      ),
      activeReadingPlanAssignmentsProvider.overrideWith(
        (ref) async => MemberScoped('guest', [_assignment]),
      ),
      readingPlanHistoryProvider.overrideWith(
        (ref) async =>
            MemberScoped('guest', const ReadingPlanAssignmentPage(items: [])),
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
        home: Scaffold(body: entry.build()),
      ),
    ),
  );
  await tester.pumpAndSettle();
  await tester.tap(find.text(entry.action));
  await tester.pumpAndSettle();
  return (container, reporter);
}

List<String> _queued(ProviderContainer container) => [
  for (final entry
      in container.read(readingPlanCheckinQueueProvider).pendingEntries())
    entry.dayId,
];

/// Answers every check-in with [error], or records it.
class _CheckinRepository extends MockReadingPlanRepository {
  _CheckinRepository(this.error);

  final Object? error;

  @override
  Future<ReadingPlanDayProgress> updateDayProgress({
    required String assignmentId,
    required String dayId,
    required ReadingPlanDayProgressStatus status,
    required ReadingPlanIdentity identity,
    String note = '',
  }) async {
    if (error case final error?) {
      throw error;
    }
    return ReadingPlanDayProgress(
      id: 'progress-$dayId',
      assignmentId: assignmentId,
      dayId: dayId,
      status: status,
      note: note,
      completedAt: DateTime.utc(2026, 9, 1),
      updatedAt: DateTime.utc(2026, 9, 1),
    );
  }
}

final _plan = ReadingPlan(
  id: 'plan-1',
  title: 'Synthetic gospel week',
  description: 'A synthetic plan for tests.',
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

const _reference = ScriptureReference(
  bookId: 'JHN',
  chapter: 1,
  startVerse: 1,
  endVerse: 5,
  referenceLabel: 'John 1:1-5',
);

final _day = ReadingPlanDay(
  id: 'day-1',
  planId: _plan.id,
  dayNumber: 1,
  title: 'Synthetic day 1',
  description: '',
  references: const [_reference],
  createdAt: DateTime.utc(2026, 9, 1),
  updatedAt: DateTime.utc(2026, 9, 1),
);

final _session = ReadingPlanSessionContext(
  planId: _plan.id,
  planTitle: _plan.title,
  assignmentId: _assignment.id,
  dayId: _day.id,
  dayNumber: _day.dayNumber,
  references: const [_reference],
);
