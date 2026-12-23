import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/study/domain/bible_reading_source.dart';
import 'package:mbc_walkwith/features/study/presentation/bible_reader_scroll_session.dart';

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
      contextProvider: () => tester.element(find.byType(ListView)),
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
}
