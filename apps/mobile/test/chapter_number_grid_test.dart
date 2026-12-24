import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/chapter_number_cell.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/chapter_number_grid.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

void main() {
  Future<void> pumpGrid(
    WidgetTester tester, {
    Locale locale = const Locale('en'),
    double textScale = 1,
    int visibleCount = 30,
    bool isShortBook = false,
    int? currentChapter,
  }) {
    tester.view.physicalSize = const Size(411, 892);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    return tester.pumpWidget(
      MaterialApp(
        locale: locale,
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        theme: AppTheme.build(null, Brightness.light),
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context)
              .copyWith(textScaler: TextScaler.linear(textScale)),
          child: child!,
        ),
        home: Scaffold(
          body: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: ChapterNumberGrid(
              bookName: 'Genesis',
              startChapter: 1,
              visibleCount: visibleCount,
              isShortBook: isShortBook,
              currentChapter: currentChapter,
              onChapterSelected: (_) {},
            ),
          ),
        ),
      ),
    );
  }

  int columnsOfFirstRow(WidgetTester tester) {
    final top = tester.getRect(find.byType(ChapterNumberCell).first).top;
    return find
        .byType(ChapterNumberCell)
        .evaluate()
        .where((cell) => tester.getRect(find.byWidget(cell.widget)).top == top)
        .length;
  }

  testWidgets('short-book chapter chips use the reader language', (
    tester,
  ) async {
    await pumpGrid(
      tester,
      locale: const Locale('es'),
      visibleCount: 4,
      isShortBook: true,
    );
    expect(find.text('Cap. 2'), findsOneWidget);

    await pumpGrid(tester, visibleCount: 4, isShortBook: true);
    expect(find.text('Ch 2'), findsOneWidget);

    await pumpGrid(
      tester,
      locale: const Locale('zh'),
      visibleCount: 4,
      isShortBook: true,
    );
    expect(find.text('第 2 章'), findsOneWidget);
  });

  testWidgets('five chapters a row, four above text 1.25, three above 1.6; '
      'a short book keeps two', (tester) async {
    for (final (textScale, columns) in const [
      (1.0, 5),
      (1.25, 5),
      (1.3, 4),
      (1.6, 4),
      (2.0, 3),
    ]) {
      await pumpGrid(tester, textScale: textScale);
      expect(columnsOfFirstRow(tester), columns, reason: 'text $textScale');
      expect(
        tester.getSize(find.byType(ChapterNumberCell).first).height,
        greaterThanOrEqualTo(48),
      );
      expect(tester.takeException(), isNull);
    }

    await pumpGrid(tester, visibleCount: 4, isShortBook: true, textScale: 2);
    expect(columnsOfFirstRow(tester), 2);
    expect(tester.takeException(), isNull);
  });

  testWidgets('the chapter being read is filled, marked by a dot and '
      'selected', (tester) async {
    await pumpGrid(tester, currentChapter: 3);
    final colorScheme = Theme.of(tester.element(find.byType(Scaffold)))
        .colorScheme;

    Material fill(String label) => tester.widget<Material>(
      find.descendant(
        of: find.widgetWithText(ChapterNumberCell, label),
        matching: find.byType(Material),
      ),
    );
    expect(fill('3').color, colorScheme.primary);
    expect(fill('4').color, isNot(colorScheme.primary));
    final number = tester.widget<Text>(find.text('3'));
    expect(number.style?.color, colorScheme.onPrimary);
    expect(number.style?.fontWeight, FontWeight.w800);
    // The dot under the number, so colour is not the only sign.
    expect(
      find.descendant(
        of: find.widgetWithText(ChapterNumberCell, '3'),
        matching: find.byType(Container),
      ),
      findsOneWidget,
    );
    expect(
      find.descendant(
        of: find.widgetWithText(ChapterNumberCell, '4'),
        matching: find.byType(Container),
      ),
      findsNothing,
    );
    expect(
      tester.getSemantics(find.bySemanticsLabel('Genesis chapter 3')),
      containsSemantics(isSelected: true, isButton: true, hasTapAction: true),
    );
    expect(
      tester.getSemantics(find.bySemanticsLabel('Genesis chapter 4')),
      containsSemantics(isSelected: false, isButton: true, hasTapAction: true),
    );
  });
}
