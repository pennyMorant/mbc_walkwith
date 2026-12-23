part of 'widget_test.dart';

/// Tapping a local notification opens its screen without Firebase (the
/// test App has no Firebase configuration), also when the tap launched the
/// App.
void registerNotificationOpenWidgetChecks() {
  Future<FakeLocalNotificationsPlugin> startApp(
    WidgetTester tester, {
    String? launchPayload,
  }) async {
    final plugin = FakeLocalNotificationsPlugin(launchPayload: launchPayload);
    final harness = await _testApp(
      providerOverrides: [
        localNotificationsProvider.overrideWithValue(
          LocalNotifications(plugin: plugin),
        ),
      ],
    );
    addTearDown(harness.close);
    await tester.runAsync(harness.seedBible);
    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.text('Study'));
    return plugin;
  }

  testWidgets('a tap on the reading plan reminder opens my reading plans', (
    tester,
  ) async {
    final plugin = await startApp(tester);
    expect(find.byType(MyReadingPlansPage), findsNothing);

    plugin.tap(AppRoutePaths.myReadingPlans);
    await _pumpUntilFound(tester, find.byType(MyReadingPlansPage));
  });

  testWidgets('a reminder tap that launched the App opens my reading plans', (
    tester,
  ) async {
    await startApp(tester, launchPayload: AppRoutePaths.myReadingPlans);

    await _pumpUntilFound(tester, find.byType(MyReadingPlansPage));
  });

  testWidgets('a tap that names a screen notifications may not open stays '
      'on the first tab', (tester) async {
    final plugin = await startApp(tester);

    plugin.tap(AppRoutePaths.givingHistory);
    await tester.pump();
    await tester.pump();

    expect(find.text('Bible'), findsWidgets);
    expect(tester.takeException(), isNull);
  });
}
