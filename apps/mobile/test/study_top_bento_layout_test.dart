import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_book.dart';
import 'package:mbc_walkwith/features/bible/domain/reading_progress_entry.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_progress.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';
import 'package:mbc_walkwith/features/study/application/study_reading_plans_provider.dart';
import 'package:mbc_walkwith/features/study/presentation/widgets/study_continue_hero_cell.dart';
import 'package:mbc_walkwith/features/study/presentation/widgets/study_quick_tile.dart';
import 'package:mbc_walkwith/features/study/presentation/widgets/study_top_bento.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'bible_translation_fixtures.dart';

/// The Study home's search and reading plan tiles: their subtitles get two
/// lines, the two tiles stay the same height, and nothing overflows on a
/// narrow phone, in Spanish or with larger text.
void main() {
  testWidgets('the search subtitle wraps to a second line instead of being '
      'cut', (tester) async {
    for (final locale in const [Locale('en'), Locale('es')]) {
      // The test font's square glyphs are about twice as wide as the App's:
      // on this wider view the subtitle needs two lines, as it does with
      // real glyphs on a 360 px phone.
      await _pumpBento(tester, locale: locale, width: 500);
      final l10n = await AppLocalizations.delegate.load(locale);

      final subtitle = find.text(l10n.bibleSearchHint);
      expect(subtitle, findsOneWidget);
      final paragraph = _paragraph(tester, subtitle);
      expect(paragraph.didExceedMaxLines, isFalse);
      final lineHeight = paragraph.getFullHeightForCaret(
        const TextPosition(offset: 0),
      );
      expect(paragraph.size.height, greaterThan(lineHeight * 1.5));
      expect(tester.takeException(), isNull);
    }
  });

  for (final scale in const [1.0, 1.3, 2.0]) {
    for (final locale in const [Locale('en'), Locale('es')]) {
      testWidgets('the tiles fit at text scale $scale in '
          '${locale.languageCode}', (tester) async {
        for (final plans in [
          const <ReadingPlanAssignment>[],
          [_plan],
        ]) {
          await _pumpBento(
            tester,
            locale: locale,
            textScale: scale,
            plans: plans,
          );

          expect(tester.takeException(), isNull);
          final tiles = find.byType(StudyQuickTile);
          expect(tiles, findsNWidgets(2));
          expect(
            tester.getSize(tiles.first).height,
            tester.getSize(tiles.last).height,
          );
          // No title or subtitle is cut, however many lines it takes.
          final texts = find.descendant(of: tiles, matching: find.byType(Text));
          for (final element in texts.evaluate()) {
            final paragraph = element.renderObject! as RenderParagraph;
            expect(paragraph.didExceedMaxLines, isFalse);
          }
        }
      });
    }
  }

  group('the continue reading card', () {
    testWidgets('names a chapter once when only the chapter is known', (
      tester,
    ) async {
      await _pumpBento(
        tester,
        locale: const Locale('en'),
        progress: const AsyncValue.data(
          ReadingProgressEntry(book: _thessalonians, chapter: 5),
        ),
      );

      final card = find.byType(StudyContinueHeroCell);
      expect(
        find.descendant(of: card, matching: find.textContaining('5')),
        findsOneWidget,
      );
    });

    testWidgets('keeps the verse it stopped at under the chapter', (
      tester,
    ) async {
      await _pumpBento(
        tester,
        locale: const Locale('en'),
        progress: const AsyncValue.data(
          ReadingProgressEntry(
            book: _thessalonians,
            chapter: 5,
            verseId: '1th.5.17',
          ),
        ),
      );

      expect(find.textContaining('5:17'), findsOneWidget);
    });

    for (final locale in const [Locale('en'), Locale('es'), Locale('zh')]) {
      testWidgets('keeps its eyebrow and action whole at twice the text size '
          '(${locale.languageCode})', (tester) async {
        await _pumpBento(
          tester,
          locale: locale,
          textScale: 2,
          progress: const AsyncValue.data(
            ReadingProgressEntry(book: _jude, chapter: 1),
          ),
        );
        final l10n = await AppLocalizations.delegate.load(locale);

        expect(tester.takeException(), isNull);
        final card = find.byType(StudyContinueHeroCell);
        for (final text in [
          l10n.continueReadingTitle,
          l10n.continueReadingAction,
        ]) {
          final paragraph = _paragraph(
            tester,
            find.descendant(of: card, matching: find.text(text)),
          );
          expect(paragraph.didExceedMaxLines, isFalse, reason: text);
        }
      });
    }

    testWidgets('fills its row when the action moves below the passage', (
      tester,
    ) async {
      // Wide enough that the passage and its label are narrower than the
      // card, as on a phone with the App's real, narrower glyphs.
      await _pumpBento(
        tester,
        locale: const Locale('es'),
        width: 900,
        textScale: 2,
        progress: const AsyncValue.data(
          ReadingProgressEntry(book: _jude, chapter: 1),
        ),
      );

      expect(
        tester.getSize(find.byType(StudyContinueHeroCell)).width,
        tester.getSize(find.byType(StudyTopBento)).width,
      );
    });

    testWidgets('opens at the verse it names, else where the chapter was '
        'scrolled to', (tester) async {
      final opened = <(String, int, bool, int?)>[];
      for (final verseId in ['jud.1.20', null]) {
        await _pumpBento(
          tester,
          locale: const Locale('en'),
          progress: AsyncValue.data(
            ReadingProgressEntry(book: _jude, chapter: 1, verseId: verseId),
          ),
          onOpenReader: (book, chapter, {restoreScrollOffset = false, verse}) =>
              opened.add((book, chapter, restoreScrollOffset, verse)),
        );
        await tester.tap(find.byType(StudyContinueHeroCell));
      }

      expect(opened, [('jud', 1, true, 20), ('jud', 1, true, null)]);
    });

    testWidgets('wraps a long passage at twice the text size instead of '
        'cutting it', (tester) async {
      await _pumpBento(
        tester,
        locale: const Locale('en'),
        textScale: 2,
        progress: const AsyncValue.data(
          ReadingProgressEntry(book: _thessalonians, chapter: 5),
        ),
      );

      expect(tester.takeException(), isNull);
      final title = find.descendant(
        of: find.byType(StudyContinueHeroCell),
        matching: find.text('1 Thessalonians 5'),
      );
      expect(_paragraph(tester, title).didExceedMaxLines, isFalse);
    });
  });
}

const _thessalonians = BibleBook(
  id: '1th',
  testament: BibleTestament.newTestament,
  category: BibleBookCategory.paulineLetters,
  nameZh: '帖撒罗尼迦前书',
  nameEn: '1 Thessalonians',
  abbreviationZh: '帖前',
  abbreviationEn: '1Th',
  chapterCount: 5,
  sortOrder: 52,
);

Future<void> _pumpBento(
  WidgetTester tester, {
  required Locale locale,
  double width = 360,
  double textScale = 1,
  List<ReadingPlanAssignment> plans = const [],
  AsyncValue<ReadingProgressEntry> progress = const AsyncValue.loading(),
  void Function(String, int, {bool restoreScrollOffset, int? verse})?
  onOpenReader,
}) async {
  tester.view.physicalSize = Size(width, 800);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);

  await tester.pumpWidget(
    ProviderScope(
      // A new scope for every pump, so the plans in the override apply.
      key: UniqueKey(),
      overrides: [
        studyReadingPlansProvider.overrideWithValue(AsyncValue.data(plans)),
        queuedReadingPlanDaysProvider.overrideWith(_NoQueuedDays.new),
      ],
      child: MaterialApp(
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
          body: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 4, 20, 14),
            child: StudyTopBento(
              translation: testWebTranslation,
              progressAsync: progress,
              onOpenReader:
                  onOpenReader ??
                  (_, _, {restoreScrollOffset = false, verse}) {},
              onOpenSearch: () {},
              onOpenReadingPlans: () {},
            ),
          ),
        ),
      ),
    ),
  );
  await tester.pump();
}

RenderParagraph _paragraph(WidgetTester tester, Finder text) {
  return tester.renderObject<RenderParagraph>(text);
}

class _NoQueuedDays extends QueuedReadingPlanDays {
  @override
  Set<ReadingPlanDayRef> build() => const {};
}

const _plan = ReadingPlanAssignment(
  id: 'assignment-1',
  planId: 'plan-1',
  planTitle: 'El Evangelio de Juan en veintiún días de lectura',
  planDurationDays: 21,
  attemptNumber: 1,
  userType: ReadingPlanUserType.external,
  userId: 'external-test',
  sourceType: ReadingPlanAssignmentSourceType.self,
  sourceId: null,
  status: ReadingPlanAssignmentStatus.active,
  startedAt: null,
  completedAt: null,
  endedAt: null,
  progress: [],
  createdAt: null,
  updatedAt: null,
);

// A short passage, so the card's content is narrower than the card.
const _jude = BibleBook(
  id: 'jud',
  testament: BibleTestament.newTestament,
  category: BibleBookCategory.generalLetters,
  nameZh: '犹大书',
  nameEn: 'Jude',
  abbreviationZh: '犹',
  abbreviationEn: 'Jude',
  chapterCount: 1,
  sortOrder: 65,
);
