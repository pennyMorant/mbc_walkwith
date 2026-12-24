import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/bible/application/bible_knowledge_providers.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_book.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/bible_book_intro_card.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/chapter_grid_header.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/chapter_grid_sheet.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/chapter_number_cell.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/chapter_number_grid.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/shared/widgets/app_chip.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

/// The chapter picker opens on the chapter being read and keeps the book
/// introduction after the chapters.
void main() {
  Future<void> pumpSheet(
    WidgetTester tester, {
    required BibleBook book,
    int? currentChapter,
    Size size = const Size(360, 640),
    double textScale = 1,
  }) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          bibleBookIntroProvider.overrideWith(
            (ref, request) async => 'The book of beginnings.',
          ),
        ],
        child: MaterialApp(
          locale: const Locale('en'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context)
                .copyWith(textScaler: TextScaler.linear(textScale)),
            child: child!,
          ),
          home: Scaffold(
            body: Align(
              alignment: Alignment.bottomCenter,
              child: ChapterGridSheet(
                book: book,
                useEnglishNames: true,
                currentChapter: currentChapter,
                onChapterSelected: (_) {},
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  Finder grid() => find.descendant(
    of: find.byType(ChapterNumberGrid),
    matching: find.byType(Scrollable),
  );

  Finder cell(String label) => find.widgetWithText(ChapterNumberCell, label);

  double offset(WidgetTester tester) =>
      tester.state<ScrollableState>(grid()).position.pixels;

  void expectInView(WidgetTester tester, String label) {
    expect(cell(label), findsOneWidget);
    final view = tester.getRect(grid());
    final rect = tester.getRect(cell(label));
    expect(rect.top, greaterThanOrEqualTo(view.top), reason: label);
    expect(rect.bottom, lessThanOrEqualTo(view.bottom), reason: label);
  }

  testWidgets('Genesis 45 is in view when the picker opens', (tester) async {
    await pumpSheet(tester, book: _genesis, currentChapter: 45);

    expect(offset(tester), greaterThan(0));
    expectInView(tester, '45');
  });

  testWidgets('Psalm 119 opens on 101–150, centred in view', (tester) async {
    await pumpSheet(
      tester,
      book: _psalms,
      currentChapter: 119,
      size: const Size(411, 892),
      textScale: 2,
    );

    final range = tester.widget<ChoiceChip>(
      find.widgetWithText(ChoiceChip, '101–150'),
    );
    expect(range.selected, isTrue);
    expect(offset(tester), greaterThan(0));
    expectInView(tester, '119');
    final view = tester.getRect(grid());
    expect(
      (tester.getRect(cell('119')).center.dy - view.center.dy).abs(),
      lessThan(tester.getSize(cell('119')).height),
    );
  });

  testWidgets('with no chapter being read the picker starts at the top', (
    tester,
  ) async {
    await pumpSheet(tester, book: _genesis);

    expect(offset(tester), 0);
    expectInView(tester, '1');
  });

  testWidgets('another range starts at its top', (tester) async {
    await pumpSheet(tester, book: _psalms, currentChapter: 149);
    expect(offset(tester), greaterThan(0));

    await tester.tap(find.widgetWithText(ChoiceChip, '51–100'));
    await tester.pumpAndSettle();
    expect(offset(tester), 0);
    expectInView(tester, '51');
  });

  testWidgets('the book introduction scrolls with the grid, after it', (
    tester,
  ) async {
    await pumpSheet(tester, book: _genesis);
    final intro = find.byType(BibleBookIntroCard);

    expect(
      find.descendant(of: find.byType(ChapterNumberGrid), matching: intro),
      findsOneWidget,
    );
    await tester.drag(grid(), const Offset(0, -2000));
    await tester.pumpAndSettle();
    expect(
      tester.getRect(intro).top,
      greaterThanOrEqualTo(tester.getRect(cell('50')).bottom),
    );
  });

  testWidgets('the chapter count in the header is neutral', (tester) async {
    await pumpSheet(tester, book: _genesis, currentChapter: 1);

    final chip = tester.widget<AppChip>(
      find.descendant(
        of: find.byType(ChapterGridHeader),
        matching: find.byType(AppChip),
      ),
    );
    expect(chip.selected, isFalse);
  });
}

const _genesis = BibleBook(
  id: 'gen',
  testament: BibleTestament.old,
  category: BibleBookCategory.law,
  nameZh: '创世记',
  nameEn: 'Genesis',
  abbreviationZh: '创',
  abbreviationEn: 'Gen',
  chapterCount: 50,
  sortOrder: 1,
);

const _psalms = BibleBook(
  id: 'psa',
  testament: BibleTestament.old,
  category: BibleBookCategory.wisdom,
  nameZh: '诗篇',
  nameEn: 'Psalms',
  abbreviationZh: '诗',
  abbreviationEn: 'Ps',
  chapterCount: 150,
  sortOrder: 19,
);
