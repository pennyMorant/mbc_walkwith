import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/study/data/reader_settings_repository.dart';
import 'package:mbc_walkwith/features/study/domain/bible_reading_source.dart';
import 'package:mbc_walkwith/features/study/domain/reader_assist_settings.dart';
import 'package:mbc_walkwith/features/study/presentation/bible_reader_scroll_session.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  test('assist settings start from defaults and round-trip', () async {
    final repository = ReaderSettingsRepository(
      await SharedPreferences.getInstance(),
    );

    final defaults = repository.readAssistSettings();
    expect(defaults.showChapterPeople, isFalse);
    expect(defaults.showChapterPlaces, isFalse);
    expect(defaults.showLexicon, isTrue);
    expect(defaults.showAiStudyHints, isTrue);
    expect(defaults.showHebrewParallel, isFalse);

    await repository.saveAssistSettings(
      const ReaderAssistSettings(
        showChapterPeople: true,
        showChapterPlaces: true,
        showLexicon: false,
        showAiStudyHints: false,
        showHebrewParallel: true,
      ),
    );

    final saved = repository.readAssistSettings();
    expect(saved.showChapterPeople, isTrue);
    expect(saved.showChapterPlaces, isTrue);
    expect(saved.showLexicon, isFalse);
    expect(saved.showAiStudyHints, isFalse);
    expect(saved.showHebrewParallel, isTrue);
  });

  test('speech rate and scroll offsets are kept per passage', () async {
    final repository = ReaderSettingsRepository(
      await SharedPreferences.getInstance(),
    );

    expect(repository.readTtsRate(), isNull);
    await repository.saveTtsRate(0.6);
    expect(repository.readTtsRate(), 0.6);

    await repository.saveScrollOffset('kjv:JHN:3', 420);
    expect(repository.readScrollOffset('kjv:JHN:3'), 420);
    expect(repository.readScrollOffset('kjv:JHN:4'), isNull);
  });

  testWidgets('the reader keeps its last scroll offset after closing', (
    tester,
  ) async {
    final saved = <String, double>{};
    final session = BibleReaderScrollSession(
      isMounted: () => true,
      contextProvider: () => tester.element(find.byType(ListView)),
      readOffset: (passageKey) => saved[passageKey],
      saveOffset: (passageKey, offset) async => saved[passageKey] = offset,
      readingSource: BibleReadingSource.personal,
    );
    session.syncScrollOffsetKey(
      translationId: 'kjv',
      bookId: 'JHN',
      chapter: 3,
    );
    await tester.pumpWidget(
      MaterialApp(
        home: ListView.builder(
          controller: session.controller,
          itemCount: 200,
          itemBuilder: (_, index) =>
              SizedBox(height: 40, child: Text('$index')),
        ),
      ),
    );

    // Scroll and close the reader before the debounced save runs.
    session.controller.jumpTo(600);
    await tester.pumpWidget(const SizedBox());
    session.dispose();
    await tester.pump();

    expect(saved['kjv:JHN:3'], 600);
  });
}
