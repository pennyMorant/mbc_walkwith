part of 'widget_test.dart';

/// Android keeps the App running when the device language changes. Content
/// the backend localizes then loads again in the new language, instead of
/// staying in the old one until the member refreshes.
void registerLocaleChangeWidgetChecks() {
  testWidgets('a device language change loads localized content again', (
    tester,
  ) async {
    final harness = await _testApp();
    addTearDown(harness.close);
    addTearDown(tester.platformDispatcher.clearLocalesTestValue);
    await tester.runAsync(harness.seedBible);
    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.text('Bible'));
    final container = ProviderScope.containerOf(
      tester.element(find.byType(StudyTab)),
    );
    final sermons = container.read(sermonsRepositoryProvider);
    final life = container.read(lifeRepositoryProvider);
    final guides = container.read(sermonDiscussionGuideRepositoryProvider);
    final locale = container.read(appContentLocaleProvider);

    tester.platformDispatcher.localesTestValue = [
      Locale(locale == 'es' ? 'en' : 'es'),
    ];
    await tester.pump();

    expect(container.read(appContentLocaleProvider), isNot(locale));
    expect(container.read(sermonsRepositoryProvider), isNot(same(sermons)));
    expect(container.read(lifeRepositoryProvider), isNot(same(life)));
    expect(
      container.read(sermonDiscussionGuideRepositoryProvider),
      isNot(same(guides)),
    );
  });

  test('only a change of content locale counts', () {
    final container = ProviderContainer.test();
    final notifier = container.read(appContentLocaleProvider.notifier);
    notifier.followDeviceLocales(const [Locale('ja'), Locale('es', 'MX')]);
    expect(container.read(appContentLocaleProvider), 'es');
    var changes = 0;
    container.listen(appContentLocaleProvider, (_, _) => changes += 1);

    notifier.followDeviceLocales(const [Locale('es', 'ES')]);
    expect(changes, 0);
    notifier.followDeviceLocales(const [
      Locale.fromSubtags(languageCode: 'zh', scriptCode: 'Hant'),
    ]);
    expect(container.read(appContentLocaleProvider), 'zh-Hant');
    expect(changes, 1);
  });
}
