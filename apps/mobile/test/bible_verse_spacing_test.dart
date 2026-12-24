import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_verse.dart';
import 'package:mbc_walkwith/features/bible/domain/study_annotation.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/bible_verse_list.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

/// Verses read as one passage: little space between them, the same line
/// height, and highlights, the parallel Hebrew line and the annotation
/// icons still kept apart.
void main() {
  for (final scale in const [0.9, 1.0, 1.35]) {
    testWidgets('verses sit close together at reader scale $scale', (
      tester,
    ) async {
      await tester.pumpWidget(_list(readerScale: scale));

      final first = tester.getRect(find.text(_verses[0].text));
      final second = tester.getRect(find.text(_verses[1].text));
      // 6 + 4 + 6 between the two paragraphs (it was 14 + 4 + 14).
      expect(second.top - first.bottom, inInclusiveRange(12, 20));
      final style = tester.widget<Text>(find.text(_verses[0].text)).style!;
      expect(style.height, 1.75);
      expect(style.fontSize, 18 * scale);
    });
  }

  testWidgets('Hebrew verses keep their taller lines and close spacing', (
    tester,
  ) async {
    await tester.pumpWidget(_list(isRtl: true));

    final first = tester.getRect(find.text(_verses[0].text));
    final second = tester.getRect(find.text(_verses[1].text));
    expect(second.top - first.bottom, inInclusiveRange(12, 20));
    expect(tester.widget<Text>(find.text(_verses[0].text)).style!.height, 1.9);
  });

  testWidgets('highlighted neighbours keep apart and around their text', (
    tester,
  ) async {
    await tester.pumpWidget(
      _list(
        annotations: {
          for (final verse in _verses)
            verse.id: StudyVerseAnnotation(
              verseId: verse.id,
              highlightColor: 'yellow',
            ),
        },
      ),
    );

    final backgrounds = find.byType(AnimatedContainer);
    expect(backgrounds, findsNWidgets(2));
    final firstBackground = tester.getRect(backgrounds.at(0));
    final secondBackground = tester.getRect(backgrounds.at(1));
    expect(
      secondBackground.top - firstBackground.bottom,
      greaterThanOrEqualTo(4),
    );

    final firstText = tester.getRect(find.text(_verses[0].text));
    expect(firstText.top - firstBackground.top, greaterThanOrEqualTo(4));
    // The highlight row of icons sits under the text, inside the background.
    final icon = tester.getRect(find.byIcon(Icons.format_color_fill).first);
    expect(icon.top - firstText.bottom, greaterThanOrEqualTo(8));
    expect(firstBackground.bottom - icon.bottom, greaterThanOrEqualTo(4));
  });

  testWidgets('the parallel Hebrew line stays apart from both verses', (
    tester,
  ) async {
    await tester.pumpWidget(
      _list(parallelHebrewByVerseNumber: const {28: _hebrew}),
    );

    final verseText = tester.getRect(find.text(_verses[0].text));
    final hebrew = tester.getRect(find.text(_hebrew));
    final nextVerse = tester.getRect(find.text(_verses[1].text));
    expect(hebrew.top - verseText.bottom, greaterThanOrEqualTo(8));
    expect(nextVerse.top - hebrew.bottom, greaterThanOrEqualTo(12));
  });

  testWidgets('every verse is still a full-width tap target', (tester) async {
    final opened = <String>[];
    // One-line verses at the smallest reader scale.
    await tester.pumpWidget(
      _list(
        verses: _shortVerses,
        readerScale: 0.9,
        onOpenVerseTools: (v) => opened.add(v.id),
      ),
    );

    final tiles = find.byType(InkWell);
    expect(tiles, findsNWidgets(2));
    for (var i = 0; i < 2; i++) {
      final size = tester.getSize(tiles.at(i));
      expect(size.height, greaterThanOrEqualTo(44));
      expect(size.width, greaterThan(300));
      await tester.tapAt(
        tester.getRect(tiles.at(i)).bottomCenter.translate(0, -2),
      );
    }
    expect(opened, ['jhn.11.35', 'jhn.11.36']);
  });
}

Widget _list({
  List<BibleVerse> verses = _verses,
  double readerScale = 1,
  bool isRtl = false,
  Map<String, StudyVerseAnnotation> annotations = const {},
  Map<int, String> parallelHebrewByVerseNumber = const {},
  ValueChanged<BibleVerse>? onOpenVerseTools,
}) {
  final keys = <String, GlobalKey>{};
  return MaterialApp(
    localizationsDelegates: AppLocalizations.localizationsDelegates,
    supportedLocales: AppLocalizations.supportedLocales,
    theme: AppTheme.build(null, Brightness.light),
    home: Scaffold(
      body: SizedBox(
        width: 360,
        child: SingleChildScrollView(
          child: BibleVerseList(
            verses: verses,
            readerScale: readerScale,
            highlightedVerseId: null,
            currentTtsVerseId: null,
            annotations: annotations,
            verseKey: (verseId) => keys.putIfAbsent(verseId, GlobalKey.new),
            isRtl: isRtl,
            parallelHebrewByVerseNumber: parallelHebrewByVerseNumber,
            onExplainVerse: null,
            onOpenVerseTools: onOpenVerseTools ?? (_) {},
          ),
        ),
      ),
    ),
  );
}

const _hebrew = 'וְיָדַ֗עְנוּ כִּֽי';

const _verses = [
  BibleVerse(id: 'rom.8.28', number: 28, text: 'All things work together.'),
  BibleVerse(id: 'rom.8.29', number: 29, text: 'Those he foreknew.'),
];

const _shortVerses = [
  BibleVerse(id: 'jhn.11.35', number: 35, text: 'Jesus wept.'),
  BibleVerse(id: 'jhn.11.36', number: 36, text: 'He loved him.'),
];
