part of 'widget_test.dart';

/// Reading aloud from the reader: a Read aloud action in the app bar while
/// nothing is read, its controls docked at the bottom while it is.
void registerReaderTtsWidgetChecks() {
  const readAloud = '朗读圣经';
  const stopReading = '停止朗读';
  final romans8 = find.textContaining('如今，那些在基督耶稣里的就不定罪了');
  final bar = find.byType(BibleTtsBar);

  Future<_TestHarness> openReader(
    WidgetTester tester, {
    String bookId = 'rom',
    int chapter = 8,
    Finder? loaded,
    Map<String, Object> sharedPreferencesValues = const {},
  }) async {
    final engine = WidgetTestTtsEngine();
    final harness = await _localizedApp(
      locale: const Locale('zh'),
      sharedPreferencesValues: sharedPreferencesValues,
      providerOverrides: [
        bibleTtsEngineFactoryProvider.overrideWithValue(() => engine),
      ],
    );
    addTearDown(harness.close);
    await tester.pumpWidget(harness.widget);
    final study = find.byType(StudyTab);
    await _pumpUntilFound(tester, study);
    unawaited(
      GoRouter.of(tester.element(study)).pushNamed(
        AppRouteNames.studyReader,
        pathParameters: {'bookId': bookId, 'chapter': '$chapter'},
      ),
    );
    await _pumpUntilFound(tester, loaded ?? romans8);
    // Past the route transition.
    await tester.pump(const Duration(milliseconds: 600));
    return harness;
  }

  Future<void> tapAndSettle(WidgetTester tester, Finder finder) async {
    await tester.tap(finder);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
  }

  testWidgets('an idle reader offers Read aloud in its app bar and shows no '
      'reading panel', (tester) async {
    await openReader(tester);

    expect(find.byTooltip(readAloud), findsOneWidget);
    expect(bar, findsNothing);
    expect(find.byTooltip(stopReading), findsNothing);
    expect(find.byTooltip('上一节'), findsNothing);
  });

  testWidgets('Read aloud docks its controls above the system inset and '
      'stopping puts them away', (tester) async {
    tester.view.padding = const FakeViewPadding(bottom: 102);
    addTearDown(tester.view.resetPadding);
    final harness = await openReader(
      tester,
      sharedPreferencesValues: const {'reader_tts_rate': 0.62},
    );

    await tapAndSettle(tester, find.byTooltip(readAloud));
    expect(bar, findsOneWidget);
    expect(find.byTooltip(readAloud), findsNothing);
    expect(find.text('正在朗读第 1 节'), findsOneWidget);
    final screenHeight =
        tester.view.physicalSize.height / tester.view.devicePixelRatio;
    const inset = 102 / 3;
    expect(tester.getRect(bar).bottom, screenHeight);
    expect(
      tester.getRect(find.byTooltip(stopReading)).bottom,
      lessThanOrEqualTo(screenHeight - inset),
    );

    // The saved speed shows, and a new one is saved.
    expect(find.text('1.29x'), findsOneWidget);
    await tapAndSettle(tester, find.byTooltip('朗读速度'));
    await tapAndSettle(tester, find.text('1.5x').last);
    expect(find.text('1.5x'), findsOneWidget);
    expect(harness.sharedPreferences.getDouble('reader_tts_rate'), 0.72);

    await tapAndSettle(tester, find.byTooltip(stopReading));
    expect(bar, findsNothing);
    expect(find.byTooltip(readAloud), findsOneWidget);
  });

  testWidgets('the docked controls leave the last verse in view', (
    tester,
  ) async {
    await openReader(
      tester,
      bookId: 'psa',
      chapter: 119,
      loaded: find.textContaining('第1节：'),
    );
    await tapAndSettle(tester, find.byTooltip(readAloud));
    expect(bar, findsOneWidget);

    final reader = find.byKey(const ValueKey('reader-content-psa-119'));
    await tester.drag(reader, const Offset(0, -8000));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 600));

    // The last verse, and the chapter navigation after it, end above the
    // controls.
    final barTop = tester.getRect(bar).top;
    final lastVerse = find.textContaining('第40节：');
    expect(lastVerse.hitTestable(), findsOneWidget);
    expect(tester.getRect(lastVerse).bottom, lessThanOrEqualTo(barTop));
    expect(
      tester.getRect(find.byType(ChapterNavBar)).bottom,
      lessThanOrEqualTo(barTop),
    );
    await tapAndSettle(tester, find.byTooltip(stopReading));
  });

  testWidgets('with reduced motion the controls appear and go at once', (
    tester,
  ) async {
    tester.platformDispatcher.accessibilityFeaturesTestValue =
        const FakeAccessibilityFeatures(disableAnimations: true);
    addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
    await openReader(tester);

    await tester.tap(find.byTooltip(readAloud));
    await tester.pump();
    final slide = tester.widget<SizeTransition>(
      find.ancestor(of: bar, matching: find.byType(SizeTransition)),
    );
    expect(slide.sizeFactor.value, 1);

    await tester.tap(find.byTooltip(stopReading));
    await tester.pump();
    expect(bar, findsNothing);
  });
}
