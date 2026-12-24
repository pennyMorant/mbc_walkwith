part of 'widget_test.dart';

/// Reading a plan day is not the member's own reading: it leaves "continue
/// reading" where it was, and the day shows the state the plan screens show.
/// A reader binds to reading aloud only for its own chapter, translation
/// and reading source.
void registerReadingSourceWidgetChecks() {
  testWidgets('opening a reading plan passage leaves continue reading as it '
      'was', (tester) async {
    final harness = await _localizedApp(locale: const Locale('zh'));
    addTearDown(harness.close);

    await tester.pumpWidget(harness.widget);
    final continueCard = find.byKey(const ValueKey('study-continue-reading'));
    final romans8 = find.descendant(
      of: continueCard,
      matching: find.text('罗马书 8'),
    );
    await _pumpUntilFound(tester, romans8);

    unawaited(
      GoRouter.of(tester.element(continueCard)).pushNamed(
        AppRouteNames.studyReader,
        pathParameters: {'bookId': 'gen', 'chapter': '1'},
        queryParameters: _planDayQuery,
      ),
    );
    await _pumpUntilFound(tester, find.textContaining('起初， 神创造天地'));
    await tester.pump(const Duration(milliseconds: 400));

    await tester.tap(find.byIcon(Icons.arrow_back_rounded).first);
    await _pumpUntilFound(tester, continueCard);
    await tester.pump(const Duration(milliseconds: 400));

    expect(romans8, findsOneWidget);
    expect(
      find.descendant(of: continueCard, matching: find.text('创世记 1')),
      findsNothing,
    );
  });

  testWidgets('the reader shows a plan day as the offline queue has it', (
    tester,
  ) async {
    final harness = await _localizedApp(
      locale: const Locale('zh'),
      providerOverrides: [
        activeReadingPlanAssignmentsProvider.overrideWith(
          (ref) async => MemberScoped('guest', [_readerPlanAssignment]),
        ),
      ],
    );
    addTearDown(harness.close);

    await tester.pumpWidget(harness.widget);
    final continueCard = find.byKey(const ValueKey('study-continue-reading'));
    await _pumpUntilFound(tester, continueCard);
    final container = ProviderScope.containerOf(tester.element(continueCard));
    final queue = container.read(readingPlanCheckinQueueProvider);
    await tester.runAsync(
      () => queue.enqueue(
        accountKey: localAccountKeyFor(null),
        assignmentId: _readerPlanAssignment.id,
        dayId: 'synthetic-day-2',
      ),
    );

    // The route carries no completion: the plan screens' state does.
    openReadingPlanDayInReader(
      tester.element(continueCard),
      ReadingPlanSessionContext(
        planId: _readerPlanAssignment.planId,
        planTitle: _readerPlanAssignment.planTitle,
        assignmentId: _readerPlanAssignment.id,
        dayId: 'synthetic-day-2',
        dayNumber: 2,
        references: const [
          ScriptureReference(
            bookId: 'gen',
            chapter: 1,
            startVerse: 1,
            endVerse: 5,
            referenceLabel: 'Genesis 1:1-5',
          ),
        ],
      ),
    );
    await _pumpUntilFound(tester, find.text('已完成'));

    // The server turned the queued check-in down: the day is open again.
    await tester.runAsync(
      () => queue.remove(
        accountKey: localAccountKeyFor(null),
        assignmentId: _readerPlanAssignment.id,
        dayId: 'synthetic-day-2',
      ),
    );
    await tester.pump();
    expect(find.text('已完成'), findsNothing);
    expect(find.text('完成今日打卡'), findsOneWidget);
  });

  testWidgets('opening a plan day stops the member reading the same chapter '
      'aloud', (tester) async {
    final engine = WidgetTestTtsEngine();
    final harness = await _localizedApp(
      locale: const Locale('zh'),
      providerOverrides: [
        bibleTtsEngineFactoryProvider.overrideWithValue(() => engine),
      ],
    );
    addTearDown(harness.close);

    await tester.pumpWidget(harness.widget);
    final continueCard = find.byKey(const ValueKey('study-continue-reading'));
    await _pumpUntilFound(tester, continueCard);
    final container = ProviderScope.containerOf(tester.element(continueCard));
    final tts = container.read(bibleReaderTtsSessionProvider);

    // The member reads Genesis 1 aloud as their own reading.
    unawaited(
      tts.play(
        verses: const [
          BibleVerse(id: 'gen.1.1', number: 1, text: '起初， 神创造天地。'),
          BibleVerse(id: 'gen.1.19', number: 19, text: '有晚上，有早晨，是第四日。'),
        ],
        translation: testCuvsTranslation,
        bookId: 'gen',
        bookName: '创世记',
        chapter: 1,
        source: BibleReadingSource.personal,
      ),
    );
    await tester.pump();
    expect(tts.state.status, BibleTtsStatus.speaking);

    // A plan day opens the same chapter: its reading is not the member's.
    unawaited(
      GoRouter.of(tester.element(continueCard)).pushNamed(
        AppRouteNames.studyReader,
        pathParameters: {'bookId': 'gen', 'chapter': '1'},
        queryParameters: _planDayQuery,
      ),
    );
    await _pumpUntilFound(tester, find.textContaining('起初， 神创造天地'));
    await tester.pump(const Duration(milliseconds: 400));

    expect(tts.state.status, BibleTtsStatus.stopped);
    expect(engine.spoken, hasLength(1));
  });

  testWidgets('a plan day shown again does not take over the member reading '
      'its chapter aloud', (tester) async {
    final engine = WidgetTestTtsEngine();
    final harness = await _localizedApp(
      locale: const Locale('zh'),
      providerOverrides: [
        bibleTtsEngineFactoryProvider.overrideWithValue(() => engine),
      ],
    );
    addTearDown(harness.close);

    await tester.pumpWidget(harness.widget);
    final continueCard = find.byKey(const ValueKey('study-continue-reading'));
    await _pumpUntilFound(tester, continueCard);
    final container = ProviderScope.containerOf(tester.element(continueCard));
    final tts = container.read(bibleReaderTtsSessionProvider);
    final router = GoRouter.of(tester.element(continueCard));
    final planBanner = find.text('我的读经计划');
    final readAloud = find.byTooltip('朗读圣经');

    Future<void> pumpUntil(bool Function() done) async {
      for (var i = 0; i < 80 && !done(); i += 1) {
        await tester.pump(const Duration(milliseconds: 100));
      }
      expect(done(), isTrue);
      // Past the route transition.
      await tester.pump(const Duration(milliseconds: 600));
    }

    bool isReading(BibleReadingSource source) => tts.isActivePassage(
      translationId: testCuvsTranslation.id,
      bookId: 'gen',
      chapter: 1,
      source: source,
    );

    // A plan day opens Genesis 1, then a personal reader of it opens over the
    // plan day (as a related sermon's reference does) and reads it aloud, now
    // at verse 19.
    unawaited(
      router.pushNamed(
        AppRouteNames.studyReader,
        pathParameters: {'bookId': 'gen', 'chapter': '1'},
        queryParameters: _planDayQuery,
      ),
    );
    await pumpUntil(() => planBanner.evaluate().isNotEmpty);
    unawaited(
      router.pushNamed(
        AppRouteNames.studyReader,
        pathParameters: {'bookId': 'gen', 'chapter': '1'},
      ),
    );
    await pumpUntil(
      () => planBanner.evaluate().isEmpty && readAloud.evaluate().isNotEmpty,
    );
    await tester.tap(readAloud);
    await tester.pump();
    // The controls slide in at the bottom.
    await tester.pump(const Duration(milliseconds: 300));
    await tester.tap(find.byIcon(Icons.skip_next));
    await tester.pump();
    expect(isReading(BibleReadingSource.personal), isTrue);
    expect(find.text('正在朗读第 19 节'), findsOneWidget);

    // Back on the plan day, the member's reading aloud goes on, but the plan
    // reader shows nothing read there and follows no verse.
    await tester.tap(find.byIcon(Icons.arrow_back_rounded).first);
    await pumpUntil(() => planBanner.evaluate().isNotEmpty);
    expect(tts.state.status, BibleTtsStatus.speaking);
    expect(isReading(BibleReadingSource.personal), isTrue);
    expect(readAloud, findsOneWidget);
    expect(find.byType(BibleTtsBar), findsNothing);
    expect(find.textContaining('正在朗读'), findsNothing);
    expect(find.byIcon(Icons.pause), findsNothing);
    expect(
      tester
          .widget<BibleVerseList>(find.byType(BibleVerseList))
          .currentTtsVerseId,
      isNull,
    );

    // Its Read aloud reads the plan day from its own visible verse instead.
    await tester.tap(readAloud);
    await tester.pump();
    expect(isReading(BibleReadingSource.readingPlan), isTrue);
    expect(engine.spoken.last, startsWith('1. 起初'));
    expect(find.text('正在朗读第 1 节'), findsOneWidget);

    await tts.stop();
    await tester.pump();
  });

  testWidgets('a language change leaves reading aloud going on, unbound from '
      'the reader, whose play reads the new translation', (tester) async {
    final engine = WidgetTestTtsEngine();
    final harness = await _testApp(
      providerOverrides: [
        bibleTtsEngineFactoryProvider.overrideWithValue(() => engine),
      ],
    );
    addTearDown(harness.close);
    addTearDown(tester.platformDispatcher.clearLocalesTestValue);
    tester.platformDispatcher.localesTestValue = const [Locale('zh')];
    await tester.pumpWidget(harness.widget);
    final study = find.byType(StudyTab);
    await _pumpUntilFound(tester, study);
    final container = ProviderScope.containerOf(tester.element(study));
    final tts = container.read(bibleReaderTtsSessionProvider);

    bool isReading(String translationId) => tts.isActivePassage(
      translationId: translationId,
      bookId: 'rom',
      chapter: 8,
      source: BibleReadingSource.personal,
    );
    String? highlightedVerse() => tester
        .widget<BibleVerseList>(find.byType(BibleVerseList))
        .currentTtsVerseId;

    // The member reads Romans 8 aloud in Chinese and opens it in the reader,
    // which follows that reading.
    unawaited(
      tts.play(
        verses: const [
          BibleVerse(id: 'rom.8.1', number: 1, text: '如今，那些在基督耶稣里的就不定罪了。'),
          BibleVerse(id: 'rom.8.28', number: 28, text: '我们晓得万事都互相效力，叫爱神的人得益处。'),
        ],
        translation: testCuvsTranslation,
        bookId: 'rom',
        bookName: '罗马书',
        chapter: 8,
        source: BibleReadingSource.personal,
      ),
    );
    await tester.pump();
    unawaited(
      GoRouter.of(tester.element(study)).pushNamed(
        AppRouteNames.studyReader,
        pathParameters: {'bookId': 'rom', 'chapter': '8'},
      ),
    );
    await _pumpUntilFound(tester, find.text('正在朗读第 1 节'));
    await tester.pump(const Duration(milliseconds: 600));
    expect(highlightedVerse(), 'rom.8.1');

    // The device language changes with the reader open: it shows the
    // English translation, and the Chinese reading is not its own.
    tester.platformDispatcher.localesTestValue = const [Locale('en')];
    await _pumpUntilFound(tester, find.byTooltip('Read aloud'));
    expect(tts.state.status, BibleTtsStatus.speaking);
    expect(isReading(testCuvsTranslation.id), isTrue);
    expect(highlightedVerse(), isNull);
    expect(find.byType(BibleTtsBar), findsNothing);
    expect(find.textContaining('Reading verse'), findsNothing);
    expect(engine.spoken, hasLength(1));

    // Its Read aloud starts a new reading in English from its visible verse.
    await tester.tap(find.byTooltip('Read aloud'));
    await tester.pump();
    expect(isReading(testWebTranslation.id), isTrue);
    expect(isReading(testCuvsTranslation.id), isFalse);
    expect(engine.spoken, hasLength(2));
    expect(engine.spoken.last, startsWith('1. '));
    expect(find.text('Reading verse 1'), findsOneWidget);

    await tts.stop();
    await tester.pump();
  });

  testWidgets('a plan day keeps no scroll position for the chapter; '
      'personal reading does', (tester) async {
    final harness = await _localizedApp(locale: const Locale('zh'));
    addTearDown(harness.close);
    final settings = ReaderSettingsRepository(harness.sharedPreferences);
    const passageKey = 'cuvs:psa:119';

    await tester.pumpWidget(harness.widget);
    final continueCard = find.byKey(const ValueKey('study-continue-reading'));
    await _pumpUntilFound(tester, continueCard);
    final router = GoRouter.of(tester.element(continueCard));

    Future<void> openAndScroll({required bool plan}) async {
      unawaited(
        router.pushNamed(
          AppRouteNames.studyReader,
          pathParameters: {'bookId': 'psa', 'chapter': '119'},
          queryParameters: plan ? _planDayQuery : const {},
        ),
      );
      await _pumpUntilFound(tester, find.textContaining('第1节'));
      await tester.pump(const Duration(milliseconds: 400));
      await tester.drag(
        find.byType(Scrollable).last,
        const Offset(0, -600),
        warnIfMissed: false,
      );
      // Past the delay after which a scroll is saved.
      await tester.pump(const Duration(milliseconds: 400));
    }

    Future<void> backToStudy(Future<void> Function() leave) async {
      await leave();
      await _pumpUntilFound(tester, continueCard);
      await tester.pump(const Duration(milliseconds: 400));
    }

    await openAndScroll(plan: true);
    await backToStudy(
      () => tester.tap(find.byIcon(Icons.arrow_back_rounded).first),
    );
    expect(settings.readScrollOffset(passageKey), isNull);

    await openAndScroll(plan: true);
    await backToStudy(() => tester.binding.handlePopRoute());
    expect(settings.readScrollOffset(passageKey), isNull);

    await openAndScroll(plan: false);
    await backToStudy(
      () => tester.tap(find.byIcon(Icons.arrow_back_rounded).first),
    );
    expect(settings.readScrollOffset(passageKey), greaterThan(0));
  });
}

/// A reader opened for a reading plan day whose route lost the day itself.
final _planDayQuery = const ReadingPlanReaderRoute(title: '').queryParameters;

final _readerPlanAssignment = ReadingPlanAssignment(
  id: 'synthetic-assignment',
  planId: 'synthetic-plan',
  planTitle: 'Synthetic plan',
  planDurationDays: 3,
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
