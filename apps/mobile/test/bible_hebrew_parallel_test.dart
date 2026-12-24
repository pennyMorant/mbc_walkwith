import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/bible/application/reader_assist_settings_provider.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_translation.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_verse.dart';
import 'package:mbc_walkwith/features/bible/domain/study_annotation.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/bible_verse_tile.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'bible_translation_fixtures.dart';

void main() {
  group('Hebrew parallel translation', () {
    test('exposes RTL, OT-only, and reference-only metadata', () {
      const wlc = testWlcTranslation;
      expect(wlc.id, BibleTranslation.hebrewParallelId);
      expect(wlc.isRtl, isTrue);
      expect(wlc.isOldTestamentOnly, isTrue);
      expect(wlc.isReferenceOnly, isTrue);

      expect(testCuvsTranslation.isRtl, isFalse);
      expect(testCuvsTranslation.isOldTestamentOnly, isFalse);
      expect(testCuvsTranslation.isReferenceOnly, isFalse);
    });
  });

  group('ReaderAssistSettingsNotifier showHebrewParallel', () {
    test('persists showHebrewParallel toggle to SharedPreferences', () async {
      SharedPreferences.setMockInitialValues(<String, Object>{});
      final prefs = await SharedPreferences.getInstance();
      final container = ProviderContainer(
        overrides: [sharedPreferencesProvider.overrideWithValue(prefs)],
      );
      addTearDown(container.dispose);

      expect(
        container.read(readerAssistSettingsProvider).showHebrewParallel,
        isFalse,
      );

      container
          .read(readerAssistSettingsProvider.notifier)
          .updateHebrewParallel(true);
      await Future<void>.delayed(Duration.zero);
      expect(
        container.read(readerAssistSettingsProvider).showHebrewParallel,
        isTrue,
      );

      expect(prefs.getBool('reader_assist_hebrew_parallel'), isTrue);
    });
  });

  group('BibleVerseTile RTL & Hebrew parallel rendering', () {
    const genesis11 = BibleVerse(id: 'gen.1.1', number: 1, text: '起初，神创造天地。');
    const hebrewText =
        'בְּרֵאשִׁ֖ית בָּרָ֣א אֱלֹהִ֑ים אֵ֥ת הַשָּׁמַ֖יִם וְאֵ֥ת הָאָֽרֶץ׃';

    testWidgets('renders parallel Hebrew block with RTL directionality', (
      tester,
    ) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: BibleVerseTile(
              verse: genesis11,
              readerScale: 1.0,
              parallelHebrewText: hebrewText,
            ),
          ),
        ),
      );

      expect(find.text('起初，神创造天地。'), findsOneWidget);
      expect(find.text(hebrewText), findsOneWidget);

      final rtlDirections = tester
          .widgetList<Directionality>(find.byType(Directionality))
          .where((d) => d.textDirection == TextDirection.rtl);
      expect(rtlDirections.length, greaterThanOrEqualTo(1));
    });

    testWidgets(
      'blocks tap, long-press, and annotation icons when reference-only',
      (tester) async {
        var tapped = false;
        var longPressed = false;
        const annotation = StudyVerseAnnotation(
          verseId: 'gen.1.1',
          isBookmarked: true,
          highlightColor: 'amber',
          noteText: 'Test note',
        );

        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: BibleVerseTile(
                verse: const BibleVerse(
                  id: 'gen.1.1',
                  number: 1,
                  text: hebrewText,
                ),
                readerScale: 1.0,
                isRtl: true,
                isReferenceOnly: true,
                annotation: annotation,
                onOpenTools: () => tapped = true,
                onExplain: () => longPressed = true,
              ),
            ),
          ),
        );

        await tester.tap(find.text(hebrewText));
        await tester.longPress(find.text(hebrewText));
        await tester.pumpAndSettle();

        expect(tapped, isFalse);
        expect(longPressed, isFalse);
        expect(find.byIcon(Icons.bookmark), findsNothing);
        expect(find.byIcon(Icons.sticky_note_2_outlined), findsNothing);
      },
    );
  });
}
