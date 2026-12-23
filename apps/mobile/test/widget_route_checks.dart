part of 'widget_test.dart';

/// Locations the App has no screen for.
void registerRouteWidgetChecks() {
  testWidgets('a location the App has no screen for opens the first tab', (
    tester,
  ) async {
    final router = createAppRouter();
    final harness = await _localizedApp(
      locale: const Locale('en'),
      router: router,
    );
    addTearDown(harness.close);
    await tester.runAsync(harness.seedBible);
    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.text('Bible'));

    router.go('/no-such-screen');
    await tester.pump();
    await tester.pump();

    expect(router.state.uri.path, AppRoutePaths.study);
    expect(tester.takeException(), isNull);
  });
}
