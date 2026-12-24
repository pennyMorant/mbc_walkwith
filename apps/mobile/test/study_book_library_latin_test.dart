import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'study_book_library_test_support.dart';

/// The book library with English and Spanish names, measured with Roboto
/// as on an Android phone.
void main() {
  setUpAll(loadSystemFont);

  for (final (locale, oldTestament) in const [
    (Locale('en'), 'Old Testament'),
    (Locale('es'), 'Antiguo Testamento'),
  ]) {
    final language = locale.languageCode;

    testWidgets('$language: two columns at 1.0, shared by every category', (
      tester,
    ) async {
      await pumpStudyTab(tester, locale: locale);

      final newTestament = await collectBookCells(tester);
      expect(newTestament, hasLength(27));
      expect(gridShape(newTestament), (
        widths: 1,
        columns: 2,
        rowsAligned: true,
      ));

      await selectTestament(tester, oldTestament);
      final old = await collectBookCells(tester);
      expect(old, hasLength(39));
      expect(gridShape(old), (widths: 1, columns: 2, rowsAligned: true));
    });

    testWidgets('$language: one column at 2.0', (tester) async {
      await pumpStudyTab(tester, locale: locale, textScale: 2);

      expect(gridShape(await collectBookCells(tester)).columns, 1);
      await selectTestament(tester, oldTestament);
      expect(gridShape(await collectBookCells(tester)).columns, 1);
    });

    for (final width in const [360.0, 411.0]) {
      for (final textScale in const [1.0, 1.3, 2.0]) {
        testWidgets('$language: every name whole at $width wide, '
            'text $textScale', (tester) async {
          await pumpStudyTab(
            tester,
            locale: locale,
            width: width,
            textScale: textScale,
          );

          expect(await collectBookCells(tester), hasLength(27));
          await selectTestament(tester, oldTestament);
          expect(await collectBookCells(tester), hasLength(39));
        });
      }
    }
  }
}
