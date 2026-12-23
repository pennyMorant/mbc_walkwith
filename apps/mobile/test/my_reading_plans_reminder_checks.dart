part of 'my_reading_plans_page_test.dart';

/// The daily reminder card and the failure reports of the current plans.
void registerReminderChecks() {
  testWidgets('a plan change that breaks in the App is reported', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    final reporter = LocalAppErrorReporter(logToConsole: false);
    late _FailingStatusActions actions;
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(preferences),
          appErrorReporterProvider.overrideWithValue(reporter),
          readingPlanActionsProvider.overrideWith(
            (ref) => actions = _FailingStatusActions(ref),
          ),
          activeReadingPlanAssignmentsProvider.overrideWith(
            (ref) async => [_assignment(title: 'Current plan')],
          ),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: const MyReadingPlansPage(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    // The server refusing the change is shown but not reported.
    actions.error = const ApiError(message: 'Assignment not found.');
    await _pausePlan(tester, 0);
    await tester.pumpAndSettle();
    expect(find.text(_actionError), findsOneWidget);
    expect(reporter.recentReports, isEmpty);

    actions.error = StateError('identity unavailable');
    await _pausePlan(tester, 0);
    await tester.pumpAndSettle();
    expect(reporter.recentReports.single.context, 'changing a reading plan');
  });

  testWidgets('a reminder the device cannot schedule tells the member', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    final reporter = LocalAppErrorReporter(logToConsole: false);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(preferences),
          appErrorReporterProvider.overrideWithValue(reporter),
          readingPlanReminderSchedulerProvider.overrideWithValue(
            _UnavailableReminderScheduler(),
          ),
        ],
        child: MaterialApp(
          locale: const Locale('en'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: const Scaffold(body: ReadingPlanReminderCard()),
        ),
      ),
    );

    await tester.tap(find.byType(Switch));
    await tester.pumpAndSettle();

    expect(find.text(_actionError), findsOneWidget);
    expect(
      reporter.recentReports.single.context,
      'scheduling the reading plan reminder',
    );
  });
}

class _UnavailableReminderScheduler implements ReadingPlanReminderScheduler {
  @override
  Future<void> scheduleDaily({
    required int hour,
    required int minute,
    required String title,
    required String body,
    required String payload,
  }) => Future.error(StateError('notifications unavailable'));

  @override
  Future<void> cancel() =>
      Future.error(StateError('notifications unavailable'));
}

const _actionError = 'Could not update the reading plan. Please try again.';

class _FailingStatusActions extends ReadingPlanActions {
  _FailingStatusActions(super.ref);

  Object error = StateError('not set');

  @override
  Future<ReadingPlanCheckinFlushResult> flushPendingCheckins() async {
    return const ReadingPlanCheckinFlushResult();
  }

  @override
  Future<void> updateStatus(
    String assignmentId,
    ReadingPlanAssignmentStatus status,
  ) async {
    throw error;
  }
}
