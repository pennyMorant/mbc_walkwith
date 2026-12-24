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
            (ref) async =>
                MemberScoped('guest', [_assignment(title: 'Current plan')]),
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
          systemNotificationPermissionServiceProvider.overrideWithValue(
            FakeNotificationPermissions(),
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

  testWidgets('a reminder the system blocks says notifications are off and '
      'turns them on', (tester) async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final scheduler = _CountingReminderScheduler();
    final permissions = FakeNotificationPermissions(
      status: PushPermissionStatus.denied,
      afterRequest: PushPermissionStatus.authorized,
    );
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(preferences),
          appErrorReporterProvider.overrideWithValue(reporter),
          readingPlanReminderSchedulerProvider.overrideWithValue(scheduler),
          systemNotificationPermissionServiceProvider.overrideWithValue(
            permissions,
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

    expect(find.text(_notificationsOff), findsOneWidget);
    expect(find.text(_actionError), findsNothing);
    expect(scheduler.scheduleCount, 0);
    expect(reporter.recentReports, isEmpty);

    await tester.tap(find.text('Turn on notifications'));
    await tester.pumpAndSettle();

    expect(permissions.requestCount, 1);
    expect(scheduler.scheduleCount, 1);
    expect(find.text(_notificationsOff), findsNothing);
    expect(reporter.recentReports, isEmpty);
  });

  testWidgets('notifications turned off in the system settings show the '
      "card's notice on the return to the App", (tester) async {
    SharedPreferences.setMockInitialValues({
      'reading_plan_reminder_enabled_v1': true,
      'push_notification_permission_requested_once': true,
    });
    final preferences = await SharedPreferences.getInstance();
    final permissions = FakeNotificationPermissions();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(preferences),
          appErrorReporterProvider.overrideWithValue(
            LocalAppErrorReporter(logToConsole: false),
          ),
          readingPlanReminderSchedulerProvider.overrideWithValue(
            _CountingReminderScheduler(),
          ),
          systemNotificationPermissionServiceProvider.overrideWithValue(
            permissions,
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
    final container = ProviderScope.containerOf(
      tester.element(find.byType(ReadingPlanReminderCard)),
    );
    await container.read(notificationPermissionProvider.notifier).current();
    await tester.pumpAndSettle();
    expect(find.text(_notificationsOff), findsNothing);

    permissions.status = PushPermissionStatus.denied;
    await container.read(notificationPermissionProvider.notifier).refresh();
    await tester.pumpAndSettle();

    expect(find.text(_notificationsOff), findsOneWidget);
  });

  testWidgets('turning notifications on that fails says so on the card', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({
      'reading_plan_reminder_enabled_v1': true,
    });
    final preferences = await SharedPreferences.getInstance();
    final permissions = FakeNotificationPermissions(
      status: PushPermissionStatus.denied,
    )..requestFailure = StateError('permission prompt unavailable');
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(preferences),
          appErrorReporterProvider.overrideWithValue(
            LocalAppErrorReporter(logToConsole: false),
          ),
          readingPlanReminderSchedulerProvider.overrideWithValue(
            _CountingReminderScheduler(),
          ),
          systemNotificationPermissionServiceProvider.overrideWithValue(
            permissions,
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
    // The App reads the permission at start.
    final container = ProviderScope.containerOf(
      tester.element(find.byType(ReadingPlanReminderCard)),
    );
    await container.read(notificationPermissionProvider.notifier).current();
    await tester.pumpAndSettle();
    expect(find.text(_notificationsOff), findsOneWidget);

    await tester.tap(find.text('Turn on notifications'));
    await tester.pumpAndSettle();

    expect(find.text(_permissionActionError), findsOneWidget);
    expect(find.textContaining('permission prompt unavailable'), findsNothing);
  });
}

const _permissionActionError =
    'Notification settings could not be updated. Please try again.';

const _notificationsOff =
    "Notifications are off for this app, so the reminder can't arrive.";

class _CountingReminderScheduler implements ReadingPlanReminderScheduler {
  int scheduleCount = 0;

  @override
  Future<void> scheduleDaily({
    required int hour,
    required int minute,
    required String title,
    required String body,
    required String payload,
  }) async {
    scheduleCount += 1;
  }

  @override
  Future<void> cancel() async {}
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
