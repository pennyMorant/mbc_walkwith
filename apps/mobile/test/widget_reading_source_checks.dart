part of 'widget_test.dart';

/// Reading a plan day is not the member's own reading: it leaves "continue
/// reading" where it was, and the day shows the state the plan screens show.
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
        queryParameters: {'source': 'plan'},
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
          (ref) async => [_readerPlanAssignment],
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
    unawaited(
      GoRouter.of(tester.element(continueCard)).pushNamed(
        AppRouteNames.studyReader,
        pathParameters: {'bookId': 'gen', 'chapter': '1'},
        queryParameters: {'source': 'plan'},
        extra: ReadingPlanSessionContext(
          planId: _readerPlanAssignment.planId,
          planTitle: _readerPlanAssignment.planTitle,
          assignmentId: _readerPlanAssignment.id,
          dayId: 'synthetic-day-2',
          dayNumber: 2,
          references: const [],
        ),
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
        queryParameters: {'source': 'plan'},
      ),
    );
    await _pumpUntilFound(tester, find.textContaining('起初， 神创造天地'));
    await tester.pump(const Duration(milliseconds: 400));

    expect(tts.state.status, BibleTtsStatus.stopped);
    expect(engine.spoken, hasLength(1));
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
          queryParameters: {if (plan) 'source': 'plan'},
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
