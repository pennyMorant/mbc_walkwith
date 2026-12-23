part of 'widget_test.dart';

/// The App schedules an enabled reading plan reminder again whenever the
/// device's time zone or language may have changed.
void registerReminderWidgetChecks() {
  Future<_RecordingReminderScheduler> startApp(
    WidgetTester tester, {
    FakeNotificationPermissions? permissions,
    AppErrorReporter? reporter,
  }) async {
    final scheduler = _RecordingReminderScheduler();
    final harness = await _testApp(
      sharedPreferencesValues: {'reading_plan_reminder_enabled_v1': true},
      providerOverrides: [
        readingPlanReminderSchedulerProvider.overrideWithValue(scheduler),
        if (reporter != null)
          appErrorReporterProvider.overrideWithValue(reporter),
        systemNotificationPermissionServiceProvider.overrideWithValue(
          permissions ?? FakeNotificationPermissions(),
        ),
      ],
    );
    addTearDown(harness.close);
    await tester.runAsync(harness.seedBible);

    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.text('Bible'));
    return scheduler;
  }

  testWidgets('App start schedules a reminder that is on again', (
    tester,
  ) async {
    final scheduler = await startApp(tester);

    expect(scheduler.scheduled, ['7:30 Daily reading reminder']);
  });

  testWidgets('a return to the foreground schedules it again', (tester) async {
    final scheduler = await startApp(tester);

    // The member may come back in another time zone without a cold start.
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump();

    expect(scheduler.scheduled, [
      '7:30 Daily reading reminder',
      '7:30 Daily reading reminder',
    ]);
  });

  testWidgets('a return to the foreground reads the notification permission '
      'once for push and the reminder', (tester) async {
    final permissions = FakeNotificationPermissions();
    await startApp(tester, permissions: permissions);
    final readsAtStart = permissions.readCount;

    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump();

    expect(permissions.readCount, readsAtStart + 1);
  });

  testWidgets('notifications allowed in the system settings schedule it on '
      'the return to the App', (tester) async {
    final permissions = FakeNotificationPermissions(
      status: PushPermissionStatus.denied,
    );
    final scheduler = await startApp(tester, permissions: permissions);
    expect(scheduler.scheduled, isEmpty);

    permissions.status = PushPermissionStatus.authorized;
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pump();

    expect(scheduler.scheduled, contains('7:30 Daily reading reminder'));
  });

  testWidgets('a new device language schedules it again in that language', (
    tester,
  ) async {
    final scheduler = await startApp(tester);
    addTearDown(tester.platformDispatcher.clearLocalesTestValue);

    tester.platformDispatcher.localesTestValue = const [Locale('es')];
    await tester.pump();

    expect(scheduler.scheduled, [
      '7:30 Daily reading reminder',
      '7:30 Recordatorio diario de lectura',
    ]);
  });

  testWidgets('a reminder the system blocks is not scheduled or reported on '
      'start, return or language change', (tester) async {
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final scheduler = await startApp(
      tester,
      permissions: FakeNotificationPermissions(
        status: PushPermissionStatus.denied,
      ),
      reporter: reporter,
    );
    addTearDown(tester.platformDispatcher.clearLocalesTestValue);

    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    tester.platformDispatcher.localesTestValue = const [Locale('es')];
    await tester.pump();

    expect(scheduler.scheduled, isEmpty);
    expect(
      reporter.recentReports.where(
        (report) => '${report.context}'.contains('reading plan reminder'),
      ),
      isEmpty,
    );
  });
}

class _RecordingReminderScheduler implements ReadingPlanReminderScheduler {
  final scheduled = <String>[];

  @override
  Future<void> scheduleDaily({
    required int hour,
    required int minute,
    required String title,
    required String body,
    required String payload,
  }) async {
    scheduled.add('$hour:$minute $title');
  }

  @override
  Future<void> cancel() async {}
}
