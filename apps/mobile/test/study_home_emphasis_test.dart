import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_book.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/bible_active_reading_dot.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/bible_book_cell.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/bible_book_section.dart';
import 'package:mbc_walkwith/features/study/presentation/widgets/study_loading_view.dart';
import 'package:mbc_walkwith/features/study/presentation/widgets/study_quick_tile.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/shared/widgets/md3_expressive.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

/// The continue-reading card is the Study home's one primary-container
/// fill: the book being read is marked by its dot and a primary title on
/// the same neutral surface as the other books.
void main() {
  testWidgets('the book being read keeps the cell surface and is marked by '
      'a dot, a bolder primary name and selected semantics', (tester) async {
    await tester.pumpWidget(
      _app(
        CustomScrollView(
          slivers: [
            BibleBookSection(
              title: 'Pauline letters',
              books: const [_romans, _galatians],
              columns: 2,
              currentBookId: _romans.id,
              useEnglishNames: true,
              onBookSelected: (_) {},
            ),
          ],
        ),
      ),
    );

    final colorScheme = _colorScheme(tester);
    final reading = _nearestMaterial(tester, 'Romans');
    final other = _nearestMaterial(tester, 'Galatians');
    expect(reading.color, other.color);
    _expectNoPrimaryContainerFill(tester);
    expect(_textColor(tester, 'Romans'), colorScheme.primary);
    expect(_textColor(tester, 'Galatians'), colorScheme.onSurface);
    expect(_textWeight(tester, 'Romans'), FontWeight.w800);
    expect(_textWeight(tester, 'Galatians'), FontWeight.w700);
    expect(
      find.descendant(
        of: find.widgetWithText(BibleBookCell, 'Romans'),
        matching: find.byType(BibleActiveReadingDot),
      ),
      findsOneWidget,
    );
    expect(find.byType(BibleActiveReadingDot), findsOneWidget);
    expect(
      _cellSemantics(tester, 'Romans'),
      containsSemantics(isSelected: true, isButton: true),
    );
    expect(
      _cellSemantics(tester, 'Galatians'),
      containsSemantics(isSelected: false, isButton: true),
    );
  });

  testWidgets('a one-book category is a category card with one cell', (
    tester,
  ) async {
    await tester.pumpWidget(
      _app(
        CustomScrollView(
          slivers: [
            BibleBookSection(
              title: 'Prophecy',
              books: const [_revelation],
              columns: 2,
              currentBookId: _revelation.id,
              useEnglishNames: true,
              onBookSelected: (_) {},
            ),
            BibleBookSection(
              title: 'History',
              books: const [_acts],
              columns: 2,
              currentBookId: _revelation.id,
              useEnglishNames: true,
              onBookSelected: (_) {},
            ),
          ],
        ),
      ),
    );

    final colorScheme = _colorScheme(tester);
    expect(find.byType(BibleBookCell), findsNWidgets(2));
    expect(find.text('1 book'), findsNWidgets(2));
    expect(find.text('22 chapters'), findsOneWidget);
    expect(
      _nearestMaterial(tester, 'Revelation').color,
      _nearestMaterial(tester, 'Acts').color,
    );
    _expectNoPrimaryContainerFill(tester);
    expect(_textColor(tester, 'Revelation'), colorScheme.primary);
    expect(_textColor(tester, 'Prophecy'), colorScheme.onSurface);
    expect(_textColor(tester, 'Acts'), colorScheme.onSurface);
    expect(find.byType(BibleActiveReadingDot), findsOneWidget);
  });

  testWidgets('while loading only the continue-reading placeholder is '
      'filled with primaryContainer', (tester) async {
    await tester.pumpWidget(_app(const StudyLoadingView()));

    final primaryContainer = _colorScheme(tester).primaryContainer;
    final filled = tester
        .widgetList<Material>(find.byType(Material))
        .where(
          (material) =>
              material.color != null &&
              material.color!.withValues(alpha: 1) == primaryContainer,
        );
    expect(filled, hasLength(1));
  });

  testWidgets('the reading plan badge is a neutral pill', (tester) async {
    await tester.pumpWidget(
      _app(
        SizedBox(
          width: 180,
          child: StudyQuickTile(
            borderRadius: BorderRadius.circular(24),
            icon: Icons.event_note_outlined,
            badgeBg: Colors.transparent,
            badgeFg: Colors.black,
            badgeShape: Md3ExpressiveBadgeShape.leaf,
            title: 'My reading plans',
            subtitle: 'Gospel of John in 21 days',
            trailingBadge: '40%',
            progress: 0.4,
            onTap: () {},
          ),
        ),
      ),
    );

    expect(find.text('40%'), findsOneWidget);
    _expectNoPrimaryContainerFill(tester);
  });
}

ColorScheme _colorScheme(WidgetTester tester) {
  return Theme.of(tester.element(find.byType(Scaffold))).colorScheme;
}

Material _nearestMaterial(WidgetTester tester, String text) {
  return tester.widget<Material>(
    find.ancestor(of: find.text(text), matching: find.byType(Material)).first,
  );
}

Color? _textColor(WidgetTester tester, String text) {
  return tester.widget<Text>(find.text(text)).style?.color;
}

FontWeight? _textWeight(WidgetTester tester, String text) {
  return tester.widget<Text>(find.text(text)).style?.fontWeight;
}

SemanticsNode _cellSemantics(WidgetTester tester, String text) {
  return tester.getSemantics(
    find.ancestor(of: find.text(text), matching: find.byType(InkWell)),
  );
}

/// No surface in the tree is filled with primaryContainer, at any opacity.
void _expectNoPrimaryContainerFill(WidgetTester tester) {
  final primaryContainer = _colorScheme(tester).primaryContainer;
  bool isPrimaryContainer(Color? color) =>
      color != null && color.withValues(alpha: 1) == primaryContainer;

  for (final material in tester.widgetList<Material>(find.byType(Material))) {
    expect(isPrimaryContainer(material.color), isFalse);
  }
  for (final box in tester.widgetList<DecoratedBox>(
    find.byType(DecoratedBox),
  )) {
    final decoration = box.decoration;
    if (decoration is BoxDecoration) {
      expect(isPrimaryContainer(decoration.color), isFalse);
    }
  }
}

Widget _app(Widget child) {
  return ProviderScope(
    child: MaterialApp(
      locale: const Locale('en'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      theme: AppTheme.build(null, Brightness.light),
      home: Scaffold(body: child),
    ),
  );
}

const _romans = BibleBook(
  id: 'rom',
  testament: BibleTestament.newTestament,
  category: BibleBookCategory.paulineLetters,
  nameZh: '罗马书',
  nameEn: 'Romans',
  abbreviationZh: '罗',
  abbreviationEn: 'Rom',
  chapterCount: 16,
  sortOrder: 45,
);

const _galatians = BibleBook(
  id: 'gal',
  testament: BibleTestament.newTestament,
  category: BibleBookCategory.paulineLetters,
  nameZh: '加拉太书',
  nameEn: 'Galatians',
  abbreviationZh: '加',
  abbreviationEn: 'Gal',
  chapterCount: 6,
  sortOrder: 48,
);

const _acts = BibleBook(
  id: 'act',
  testament: BibleTestament.newTestament,
  category: BibleBookCategory.acts,
  nameZh: '使徒行传',
  nameEn: 'Acts',
  abbreviationZh: '徒',
  abbreviationEn: 'Acts',
  chapterCount: 28,
  sortOrder: 44,
);

const _revelation = BibleBook(
  id: 'rev',
  testament: BibleTestament.newTestament,
  category: BibleBookCategory.apocalyptic,
  nameZh: '启示录',
  nameEn: 'Revelation',
  abbreviationZh: '启',
  abbreviationEn: 'Rev',
  chapterCount: 22,
  sortOrder: 66,
);
