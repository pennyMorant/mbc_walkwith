import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_book.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/bible_book_section.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/chapter_grid_sheet.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/chapter_number_cell.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/chapter_number_grid.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/shared/widgets/app_chip.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

void main() {
  testWidgets(
    'chapter sheet stacks long book name and count on a narrow view',
    (tester) async {
      tester.view.physicalSize = const Size(320, 640);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(
        _app(
          textScaler: const TextScaler.linear(1.3),
          child: ChapterGridSheet(
            book: _songOfSolomon,
            useEnglishNames: true,
            currentChapter: 3,
            onChapterSelected: (_) {},
          ),
        ),
      );
      await tester.pumpAndSettle();

      final title = find.text(_songOfSolomon.nameEn);
      final count = find.byType(AppChip).first;
      expect(
        tester.getTopLeft(count).dy,
        greaterThan(tester.getBottomLeft(title).dy),
      );
      expect(
        tester
            .widget<ChapterNumberCell>(
              find.widgetWithText(ChapterNumberCell, '3'),
            )
            .current,
        isTrue,
      );
      // Only the chapter buttons: no Read button or divider.
      expect(
        find.byType(ChapterNumberCell),
        findsNWidgets(_songOfSolomon.chapterCount),
      );
      expect(find.byType(FilledButton), findsNothing);
      expect(find.byType(Divider), findsNothing);
      // The book introduction follows the chapters in the same scroll view.
      final introIcon = find.byIcon(Icons.menu_book_outlined);
      expect(introIcon, findsOneWidget);
      expect(
        find.descendant(
          of: find.byType(ChapterNumberGrid),
          matching: introIcon,
        ),
        findsOneWidget,
      );
      expect(
        tester.getTopLeft(introIcon).dy,
        greaterThanOrEqualTo(
          tester.getBottomLeft(find.widgetWithText(ChapterNumberCell, '8')).dy,
        ),
      );
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('book section stacks localized title and count for large text', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      _app(
        textScaler: const TextScaler.linear(1.3),
        child: CustomScrollView(
          slivers: [
            BibleBookSection(
              title: 'Libros poéticos y sapienciales',
              books: const [_songOfSolomon],
              columns: 1,
              currentBookId: _songOfSolomon.id,
              useEnglishNames: true,
              onBookSelected: (_) {},
            ),
          ],
        ),
      ),
    );

    final title = find.text('Libros poéticos y sapienciales');
    final count = find.byType(AppChip).first;
    expect(
      tester.getTopLeft(count).dy,
      greaterThan(tester.getBottomLeft(title).dy),
    );
    final bookTile = find.text(_songOfSolomon.nameEn);
    expect(bookTile, findsOneWidget);
    final selectedSemantics = tester.widgetList<Semantics>(
      find.ancestor(of: bookTile, matching: find.byType(Semantics)),
    );
    expect(selectedSemantics.any((s) => s.properties.selected == true), isTrue);
    expect(tester.takeException(), isNull);
  });
}

Widget _app({
  required Widget child,
  TextScaler textScaler = TextScaler.noScaling,
}) {
  return ProviderScope(
    child: MaterialApp(
      locale: const Locale('es'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      theme: AppTheme.build(null, Brightness.light),
      builder: (context, appChild) => MediaQuery(
        data: MediaQuery.of(context).copyWith(textScaler: textScaler),
        child: appChild!,
      ),
      home: Scaffold(body: child),
    ),
  );
}

const _songOfSolomon = BibleBook(
  id: 'sng',
  testament: BibleTestament.old,
  category: BibleBookCategory.wisdom,
  nameZh: '雅歌',
  nameEn: 'Song of Solomon',
  abbreviationZh: '歌',
  abbreviationEn: 'Song',
  chapterCount: 8,
  sortOrder: 22,
);
