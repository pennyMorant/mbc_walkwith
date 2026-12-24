import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/localization/app_content_locale.dart';
import 'package:mbc_walkwith/core/providers/provider_retry.dart';
import 'package:mbc_walkwith/features/bible/application/bible_text_providers.dart';
import 'package:mbc_walkwith/features/bible/application/reader_assist_settings_provider.dart';
import 'package:mbc_walkwith/features/bible/application/study_annotation_providers.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_verse.dart';
import 'package:mbc_walkwith/features/bible/domain/reader_assist_settings.dart';
import 'package:mbc_walkwith/features/bible/presentation/bible_reader_chapter_state.dart';
import 'package:mbc_walkwith/features/sermons/data/sermons_repository.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_book.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/related_sermons_section.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_discovery_facets.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_list_request.dart';
import 'package:mbc_walkwith/features/bible/presentation/widgets/study_chapter_header.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'bible_translation_fixtures.dart';

void main() {
  testWidgets('chapter header contains no fixed sermon copy', (tester) async {
    await tester.pumpWidget(
      _testApp(
        const StudyChapterHeader(
          book: _romans,
          chapter: 1,
          useEnglishNames: false,
          translationLabel: 'CUVS',
          relatedSermonCount: 0,
        ),
      ),
    );

    expect(find.text('罗马书 1'), findsOneWidget);
    expect(find.text('在苦难中的盼望'), findsNothing);
    expect(find.textContaining('AI'), findsNothing);
  });

  testWidgets('related sermon card renders repository sermon data', (
    tester,
  ) async {
    await tester.pumpWidget(
      _testApp(
        RelatedSermonsSection(
          sermons: const [_relatedSermon],
          onReferenceSelected: (_) {},
        ),
      ),
    );

    expect(find.text('相关讲道'), findsOneWidget);
    expect(find.text(_relatedSermon.title), findsOneWidget);
    expect(find.textContaining(_relatedSermon.speaker), findsOneWidget);
  });

  testWidgets('the reader keeps its related sermons when they cannot load in '
      'a new App language', (tester) async {
    final sermons = _OfflineAfterFirstSermons();
    await tester.pumpWidget(
      ProviderScope(
        retry: appProviderRetry,
        overrides: [
          appErrorReporterProvider.overrideWithValue(
            LocalAppErrorReporter(logToConsole: false),
          ),
          sermonsRepositoryProvider.overrideWithValue(sermons),
          bibleBookProvider.overrideWith((ref, request) async => _romans),
          bibleChapterVersesProvider.overrideWith(
            (ref, request) async => const <BibleVerse>[],
          ),
          studyAnnotationsProvider.overrideWith((ref, request) async => {}),
          readerAssistSettingsProvider.overrideWithBuild(
            (ref, notifier) => const ReaderAssistSettings(),
          ),
        ],
        child: _testApp(
          Consumer(
            builder: (context, ref, _) {
              final chapter = BibleReaderChapterState.watch(
                ref: ref,
                translation: testWebTranslation,
                bookId: 'rom',
                chapter: 1,
                targetVerseId: null,
              );
              return Column(
                children: [
                  for (final sermon in chapter.recommendedSermons)
                    Text(sermon.title),
                ],
              );
            },
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text(_relatedSermon.title), findsOneWidget);

    // The device language changes while the App is offline.
    ProviderScope.containerOf(tester.element(find.byType(Scaffold)))
        .read(appContentLocaleProvider.notifier)
        .followDeviceLocales(const [Locale('ja'), Locale('es')]);
    // The refresh and both automatic retries fail.
    for (var step = 0; step < 6; step += 1) {
      await tester.pump(const Duration(milliseconds: 500));
      expect(
        find.text(_relatedSermon.title),
        findsOneWidget,
        reason: 'step $step',
      );
    }
    await tester.pumpAndSettle();

    expect(sermons.recommendationLoads, 4);
    expect(find.text(_relatedSermon.title), findsOneWidget);
  });
}

/// Recommends [_relatedSermon] once, then the network is gone.
class _OfflineAfterFirstSermons implements SermonsRepository {
  int recommendationLoads = 0;

  @override
  Future<List<Sermon>> getRecommendedSermons({
    required String bookId,
    required int chapter,
    String? verseId,
    int limit = 3,
  }) async {
    recommendationLoads += 1;
    if (recommendationLoads > 1) {
      throw const ApiError(
        message: 'Failed host lookup',
        code: ApiError.networkRequestFailedCode,
        category: ApiErrorCategory.network,
        retryable: true,
      );
    }
    return const [_relatedSermon];
  }

  @override
  Future<List<Sermon>> getSermons({
    SermonListRequest request = const SermonListRequest(),
  }) => throw UnimplementedError();

  @override
  Stream<List<Sermon>> watchSermons({
    SermonListRequest request = const SermonListRequest(),
  }) => throw UnimplementedError();

  @override
  Future<Sermon?> getSermonById(String sermonId) => throw UnimplementedError();

  @override
  Stream<Sermon?> watchSermonById(String sermonId) =>
      throw UnimplementedError();

  @override
  Future<SermonDiscoveryFacets> getDiscoveryFacets() =>
      throw UnimplementedError();
}

Widget _testApp(Widget child) {
  return MaterialApp(
    locale: const Locale('zh'),
    localizationsDelegates: AppLocalizations.localizationsDelegates,
    supportedLocales: AppLocalizations.supportedLocales,
    theme: AppTheme.build(null, Brightness.light),
    home: Scaffold(body: child),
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

const _relatedSermon = Sermon(
  id: 'sermon-romans-1',
  title: '因信而活',
  speaker: '陈牧师',
  date: '2026-09-27',
  series: '罗马书',
  primaryReference: '罗马书 1:16-17',
  duration: Duration(minutes: 35),
  summary: '从福音的大能理解义人因信得生。',
  outline: [],
  references: [
    SermonReference(
      reference: '罗马书 1:16-17',
      verseId: 'rom.1.16',
      note: '核心经文',
    ),
  ],
);
