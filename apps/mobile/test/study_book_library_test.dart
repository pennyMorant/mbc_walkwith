import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'study_book_library_test_support.dart';

/// The Study tab's book library: every category is open and its books sit
/// in one aligned grid per testament. Chinese names measure as on a phone
/// with the test font (see `loadSystemFont`); Latin names are checked in
/// study_book_library_latin_test.dart.
void main() {
  testWidgets('zh: three columns at 1.0, shared by every category', (
    tester,
  ) async {
    await pumpStudyTab(tester, locale: const Locale('zh'));

    final newTestament = await collectBookCells(tester);
    expect(newTestament, hasLength(27));
    expect(gridShape(newTestament), (widths: 1, columns: 3, rowsAligned: true));

    await selectTestament(tester, '旧约');
    final oldTestament = await collectBookCells(tester);
    expect(oldTestament, hasLength(39));
    expect(gridShape(oldTestament), (widths: 1, columns: 3, rowsAligned: true));
  });

  testWidgets('zh: one column at 2.0', (tester) async {
    await pumpStudyTab(tester, locale: const Locale('zh'), textScale: 2);

    expect(gridShape(await collectBookCells(tester)).columns, 1);
    await selectTestament(tester, '旧约');
    expect(gridShape(await collectBookCells(tester)).columns, 1);
  });

  for (final width in const [360.0, 411.0]) {
    for (final textScale in const [1.0, 1.3, 2.0]) {
      testWidgets('zh: every name whole at $width wide, text $textScale', (
        tester,
      ) async {
        await pumpStudyTab(
          tester,
          locale: const Locale('zh'),
          width: width,
          textScale: textScale,
        );

        expect(await collectBookCells(tester), hasLength(27));
        await selectTestament(tester, '旧约');
        expect(await collectBookCells(tester), hasLength(39));
      });
    }
  }

  testWidgets('a one-chapter book opens the reader; others open the '
      'chapter picker', (tester) async {
    await pumpStudyTab(tester, locale: const Locale('zh'));

    await tester.tap(find.text('罗马书'));
    await tester.pumpAndSettle();
    expect(
      find.descendant(
        of: find.byType(BottomSheet),
        matching: find.text('16 章'),
      ),
      findsOneWidget,
    );
    Navigator.of(tester.element(find.byType(BottomSheet))).pop();
    await tester.pumpAndSettle();

    // Jude, in the last letters category, is one chapter long.
    await tester.scrollUntilVisible(
      find.text('犹大书'),
      300,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.text('犹大书'));
    await tester.pumpAndSettle();
    expect(find.text('reader jud 1'), findsOneWidget);
    expect(find.byType(BottomSheet), findsNothing);
  });

  testWidgets('the chapter picker covers the navigation bar and keeps clear '
      'of the home indicator', (tester) async {
    await pumpStudyTab(tester, locale: const Locale('zh'), bottomInset: 34);

    await tester.ensureVisible(find.text('罗马书'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('罗马书'));
    await tester.pumpAndSettle();
    expect(find.byType(BottomSheet), findsOneWidget);
    expect(find.byType(NavigationBar).hitTestable(), findsNothing);
    final chapters = find.descendant(
      of: find.byType(BottomSheet),
      matching: find.byType(Scrollable),
    );
    expect(tester.getRect(chapters.last).bottom, lessThanOrEqualTo(892 - 34));
    expect(
      tester.getSize(find.byType(BottomSheet)).height,
      lessThanOrEqualTo(892 * 0.8),
    );
  });
}
