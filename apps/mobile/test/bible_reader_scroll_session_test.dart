import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_reading_source.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_verse.dart';
import 'package:mbc_walkwith/features/bible/presentation/bible_reader_scroll_session.dart';

/// Only the member's own reading keeps where a chapter was scrolled to; the
/// session follows the reader when it moves between personal reading and a
/// reading plan day.
void main() {
  testWidgets('the saved scroll position follows the reading source', (
    tester,
  ) async {
    final saved = <String, double>{};
    final session = BibleReaderScrollSession(
      isMounted: () => true,
      readOffset: (key) => saved[key],
      saveOffset: (key, offset) async => saved[key] = offset,
      readingSource: BibleReadingSource.readingPlan,
    );
    await tester.pumpWidget(
      MaterialApp(
        home: ListView(
          controller: session.controller,
          children: [
            for (var i = 0; i < 40; i += 1) const SizedBox(height: 100),
          ],
        ),
      ),
    );

    Future<void> scrollTo(double offset) async {
      session.controller.jumpTo(offset);
      // Past the delay after which a scroll is saved.
      await tester.pump(const Duration(milliseconds: 400));
    }

    session.syncScrollOffsetKey(
      translationId: 'web',
      bookId: 'psa',
      chapter: 118,
    );
    await scrollTo(300);
    expect(saved, isEmpty);

    // Personal reading on the next chapter does not take the plan's place.
    session.updateReadingSource(BibleReadingSource.personal);
    session.syncScrollOffsetKey(
      translationId: 'web',
      bookId: 'psa',
      chapter: 119,
    );
    await scrollTo(500);
    expect(saved, {'web:psa:119': 500});

    // A plan day on the next chapter leaves the personal place as it was.
    session.updateReadingSource(BibleReadingSource.readingPlan);
    session.syncScrollOffsetKey(
      translationId: 'web',
      bookId: 'psa',
      chapter: 120,
    );
    await scrollTo(200);
    await tester.pumpWidget(const SizedBox.shrink());
    session.dispose();
    expect(saved, {'web:psa:119': 500});
  });

  testWidgets('a verse scrolled out of sight behind what is above the list '
      'is not in view', (tester) async {
    final session = BibleReaderScrollSession(
      isMounted: () => true,
      readOffset: (_) => null,
      saveOffset: (_, _) async {},
      readingSource: BibleReadingSource.readingPlan,
    );
    addTearDown(session.dispose);
    final verses = [
      for (var i = 1; i <= 40; i += 1)
        BibleVerse(id: 'psa.119.$i', number: i, text: 'Verse $i'),
    ];
    await tester.pumpWidget(
      MaterialApp(
        home: Column(
          children: [
            // The app bar and the plan day's banner.
            const SizedBox(height: 250),
            Expanded(
              child: SingleChildScrollView(
                controller: session.controller,
                child: Column(
                  children: [
                    for (final verse in verses)
                      SizedBox(key: session.verseKey(verse.id), height: 100),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );

    expect(session.firstVisibleVerseIndex(verses), 0);
    session.controller.jumpTo(300);
    await tester.pump(const Duration(milliseconds: 400));
    expect(session.firstVisibleVerseIndex(verses), 3);
  });
}
