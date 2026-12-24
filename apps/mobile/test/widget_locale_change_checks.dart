part of 'widget_test.dart';

/// Android keeps the App running when the device language changes. Content
/// the backend localizes then loads again in the new language as a refresh:
/// an open sermon keeps its page, and its player panel, while it does.
void registerLocaleChangeWidgetChecks() {
  testWidgets('a device language change refreshes an open sermon in place', (
    tester,
  ) async {
    late _LocalizedSermonsRepository repository;
    final harness = await _testApp(
      providerOverrides: [
        sermonsRepositoryProvider.overrideWith(
          (ref) => repository = _LocalizedSermonsRepository(
            ref.contentLocaleReader(),
          ),
        ),
      ],
    );
    addTearDown(harness.close);
    addTearDown(tester.platformDispatcher.clearLocalesTestValue);
    await tester.runAsync(harness.seedBible);
    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.text('Bible'));
    final study = tester.element(find.byType(StudyTab));
    final container = ProviderScope.containerOf(study);
    final sermonId = mock_sermons.sermons.first.id;
    unawaited(GoRouter.of(study).push('/sermons/$sermonId'));
    await _pumpUntilFound(tester, find.byType(SermonPlayerPanel));
    final panel = tester.state(find.byType(SermonPlayerPanel));
    final first = container.read(appContentLocaleProvider);
    final next = first == 'es' ? 'en' : 'es';
    final answer = repository.gate = Completer<void>();

    tester.platformDispatcher.localesTestValue = [Locale(next)];
    for (var frame = 0; frame < 5; frame += 1) {
      await tester.pump(const Duration(milliseconds: 50));
      // Refreshing: the sermon in the old language, its player panel kept.
      expect(find.text('title-$first'), findsWidgets);
      expect(tester.state(find.byType(SermonPlayerPanel)), same(panel));
    }
    answer.complete();
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(milliseconds: 50));

    expect(repository.watchedIn, [first, next]);
    expect(find.text('title-$next'), findsWidgets);
    expect(tester.state(find.byType(SermonPlayerPanel)), same(panel));
  });

  testWidgets('a Taiwan device without a script shows Traditional Chinese', (
    tester,
  ) async {
    final harness = await _testApp();
    addTearDown(harness.close);
    addTearDown(tester.platformDispatcher.clearLocalesTestValue);
    tester.platformDispatcher.localesTestValue = const [Locale('zh', 'TW')];
    await tester.runAsync(harness.seedBible);
    await tester.pumpWidget(harness.widget);
    await _pumpUntilFound(tester, find.byType(StudyTab));

    final study = tester.element(find.byType(StudyTab));
    expect(Localizations.localeOf(study).scriptCode, 'Hant');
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

/// The mock sermons titled by the content locale each request is sent in; a
/// detail request waits for [gate] when one is set.
class _LocalizedSermonsRepository extends _FakeSermonsRepository {
  _LocalizedSermonsRepository(this.contentLocale);

  final String Function() contentLocale;
  final watchedIn = <String>[];
  Completer<void>? gate;

  @override
  Stream<Sermon?> watchSermonById(String sermonId) async* {
    final locale = contentLocale();
    watchedIn.add(locale);
    await gate?.future;
    final sermon = await getSermonById(sermonId);
    yield sermon == null
        ? null
        : Sermon(
            id: sermon.id,
            title: 'title-$locale',
            speaker: sermon.speaker,
            date: sermon.date,
            series: sermon.series,
            primaryReference: sermon.primaryReference,
            duration: sermon.duration,
            summary: sermon.summary,
            outline: sermon.outline,
            references: sermon.references,
            audioUrl: sermon.audioUrl,
          );
  }
}
