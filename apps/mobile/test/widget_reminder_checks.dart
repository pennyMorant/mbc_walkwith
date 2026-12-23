part of 'widget_test.dart';

/// The App schedules an enabled reading plan reminder again whenever the
/// device's time zone or language may have changed.
void registerReminderWidgetChecks() {
  Future<_RecordingReminderScheduler> startApp(WidgetTester tester) async {
    final scheduler = _RecordingReminderScheduler();
    final harness = await _testApp(
      sharedPreferencesValues: {'reading_plan_reminder_enabled_v1': true},
      providerOverrides: [
        readingPlanReminderSchedulerProvider.overrideWithValue(scheduler),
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
