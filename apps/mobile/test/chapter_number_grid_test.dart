import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/chapter_number_grid.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';

void main() {
  Future<void> pumpGrid(WidgetTester tester, Locale locale) {
    return tester.pumpWidget(
      MaterialApp(
        locale: locale,
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: Scaffold(
          body: ChapterNumberGrid(
            bookName: 'Ruth',
            startChapter: 1,
            visibleCount: 4,
            isShortBook: true,
            textScale: 1,
            currentChapter: 1,
            onChapterSelected: (_) {},
          ),
        ),
      ),
    );
  }

  testWidgets('short-book chapter chips use the reader language', (
    tester,
  ) async {
    await pumpGrid(tester, const Locale('es'));
    expect(find.text('Cap. 2'), findsOneWidget);

    await pumpGrid(tester, const Locale('en'));
    expect(find.text('Ch 2'), findsOneWidget);

    await pumpGrid(tester, const Locale('zh'));
    expect(find.text('第 2 章'), findsOneWidget);
  });
}
