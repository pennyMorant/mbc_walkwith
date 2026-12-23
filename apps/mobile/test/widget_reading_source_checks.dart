part of 'widget_test.dart';

/// Reading a plan day is not the member's own reading: it leaves "continue
/// reading" where it was.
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
}
