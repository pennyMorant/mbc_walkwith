import 'dart:io';
import 'dart:ui';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/content_packs/content_pack_manager.dart';
import 'package:mbc_walkwith/core/content_packs/content_pack_models.dart';
import 'package:mbc_walkwith/core/database/app_database.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/features/bible/application/bible_text_providers.dart';
import 'package:mbc_walkwith/features/bible/application/current_bible_translation_provider.dart';
import 'package:mbc_walkwith/features/bible/data/bible_tts_engine_setup.dart';
import 'package:mbc_walkwith/features/bible/data/study_repository.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_translation.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

import 'bible_translation_fixtures.dart';
import 'test_database.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('with the bundled pack manifest', () {
    late LocalStudyRepository repository;
    late ProviderContainer container;

    setUp(() async {
      sqfliteFfiInit();
      final tempDir = await Directory.systemTemp.createTemp('bible_select_');
      addTearDown(() => tempDir.delete(recursive: true));
      final manager = ContentPackManager(
        rootDirectory: tempDir,
        errorReporter: LocalAppErrorReporter(logToConsole: false),
        databaseOpener: (path) => databaseFactoryFfi.openDatabase(
          path,
          options: OpenDatabaseOptions(readOnly: true, singleInstance: false),
        ),
        maxOpenConnections: 2,
      );
      addTearDown(manager.closeAll);
      final database = AppDatabase(openTestDatabaseConnection());
      addTearDown(database.close);
      repository = LocalStudyRepository(
        database: database,
        contentPackManager: manager,
      );
      container = ProviderContainer(
        overrides: [studyRepositoryProvider.overrideWithValue(repository)],
      );
      addTearDown(container.dispose);
    });

    test('a Spanish App reads the Reina-Valera 1909', () async {
      final translation = await container.read(
        currentBibleTranslationProvider(const Locale('es')).future,
      );

      expect(translation.id, 'rvr1909');
      expect(translation.name, 'Reina-Valera 1909');
      expect(translation.abbreviation, 'RVR1909');
      expect(translation.localeCode, 'es');
      expect(translation.usesEnglishNames, isFalse);

      final genesis = await repository.getChapterVerses(
        'gen',
        1,
        translation.id,
      );
      expect(genesis.first.text, startsWith('En el principio'));
      final books = await repository.getBibleBooks(translation.id);
      expect(books.first.nameZh, 'Génesis');
      expect(books.firstWhere((book) => book.id == 'mat').nameZh, 'Mateo');
      expect(
        BibleTtsEngineSetup.speechLanguageFor(translation.localeCode),
        'es-ES',
      );
    });

    test('a Latin American Spanish App reads it too', () async {
      final translation = await container.read(
        currentBibleTranslationProvider(const Locale('es', 'MX')).future,
      );

      expect(translation.id, 'rvr1909');
    });

    test('the Spanish pack has the verse ids of the English one', () async {
      // Notes, highlights and reading plans keep their verse ids when the
      // App language changes; only Romans places its closing doxology
      // differently (WEB 14:24-26, the 1909 text 16:25-27, as the KJV).
      final english = await repository.getBibleBooks('web');
      final spanish = await repository.getBibleBooks('rvr1909');
      expect(
        [for (final book in spanish) '${book.id}:${book.chapterCount}'],
        [for (final book in english) '${book.id}:${book.chapterCount}'],
      );

      Future<List<String>> idsOf(String bookId, int chapter, String id) async {
        final verses = await repository.getChapterVerses(bookId, chapter, id);
        expect(verses.where((verse) => verse.text.trim().isEmpty), isEmpty);
        return [for (final verse in verses) verse.id];
      }

      for (final (bookId, chapter) in const [
        ('num', 13),
        ('1sa', 24),
        ('job', 39),
        ('job', 40),
        ('jon', 1),
        ('jon', 2),
        ('2co', 13),
      ]) {
        expect(
          await idsOf(bookId, chapter, 'rvr1909'),
          await idsOf(bookId, chapter, 'web'),
          reason: '$bookId $chapter',
        );
      }
      final jonah = await repository.getChapterVerses('jon', 1, 'rvr1909');
      expect(jonah.last.id, 'jon.1.17');
      expect(
        jonah.last.text,
        startsWith('Mas Jehová había prevenido un gran pez'),
      );
      expect((await idsOf('rom', 14, 'rvr1909')).length, 23);
      expect((await idsOf('rom', 16, 'rvr1909')).length, 27);
    });

    test('English search finds words with an apostrophe', () async {
      Future<List<String>> textsFor(String query) async {
        final results = await repository.searchBibleVerses(
          query: query,
          translationId: 'web',
        );
        return [for (final result in results) result.text];
      }

      // WEB writes ’; members type either.
      for (final query in ["God's love", 'God’s love']) {
        expect(
          (await textsFor(query)).where((text) => text.contains('God’s love')),
          hasLength(10),
          reason: query,
        );
      }
      for (final query in ["God's", "don't"]) {
        expect(
          await textsFor(query),
          everyElement(
            contains(RegExp(query.replaceAll("'", '’'), caseSensitive: false)),
          ),
          reason: query,
        );
        expect(await textsFor(query), hasLength(30), reason: query);
      }
    });

    test('Chinese and Spanish search find their verses', () async {
      for (final (translationId, query, verseId) in const [
        ('cuvs', '神爱世人', 'jhn.3.16'),
        ('cuvs', '神爱世人，甚至', 'jhn.3.16'),
        ('cuvs', '神爱世人甚至', 'jhn.3.16'),
        ('cuvs', '神 爱世人', 'jhn.3.16'),
        ('cuvs', '万事互相效力', 'rom.8.28'),
        ('cuvt', '上帝愛世人', 'jhn.3.16'),
        ('rvr1909', 'Jehová es mi pastor', 'psa.23.1'),
        ('rvr1909', 'jehova es mi pastor; nada', 'psa.23.1'),
      ]) {
        final results = await repository.searchBibleVerses(
          query: query,
          translationId: translationId,
        );
        expect(results.firstOrNull?.verseId, verseId, reason: query);
      }
    });

    test('each App language gets the installed pack for it', () async {
      Future<String> idFor(Locale locale) async {
        final translation = await container.read(
          currentBibleTranslationProvider(locale).future,
        );
        return translation.id;
      }

      expect(await idFor(const Locale('en', 'US')), 'web');
      expect(await idFor(const Locale('zh')), 'cuvs');
      expect(
        await idFor(
          const Locale.fromSubtags(languageCode: 'zh', scriptCode: 'Hans'),
        ),
        'cuvs',
      );
      expect(
        await idFor(
          const Locale.fromSubtags(languageCode: 'zh', scriptCode: 'Hant'),
        ),
        'cuvt',
      );
      expect(await idFor(const Locale('zh', 'TW')), 'cuvt');
      expect(await idFor(const Locale('zh', 'HK')), 'cuvt');
      expect(await idFor(const Locale('es')), 'rvr1909');
      // Hebrew is a reference pack for the parallel, not a reading one.
      expect(await idFor(const Locale('he')), 'web');
      // No pack in the language: English.
      expect(await idFor(const Locale('fr')), 'web');
    });

    test('a translation the manifest does not have is an error', () async {
      await expectLater(
        repository.getChapterVerses('gen', 1, 'rvr1960'),
        throwsA(isA<ContentPackException>()),
      );
      await expectLater(
        repository.getBibleBooks('rvr1960'),
        throwsA(isA<ContentPackException>()),
      );
    });
  });

  group('BibleTranslation.forContentLocale', () {
    const french = BibleTranslation(
      id: 'fr-test',
      localeCode: 'fr',
      name: 'Synthetic French',
      abbreviation: 'SYN',
    );

    test('a pack in the App language is preferred once it ships', () {
      final translation = BibleTranslation.forContentLocale('fr', [
        ...testBundledTranslations,
        french,
      ]);

      expect(translation, same(french));
    });

    test('the content locale first, then its language, then English', () {
      // Both Chinese packs: the one in the locale's own script.
      expect(
        BibleTranslation.forContentLocale('zh-Hant', testBundledTranslations),
        same(testCuvtTranslation),
      );
      // Only the other script ships: still Chinese, not English.
      expect(
        BibleTranslation.forContentLocale('zh-Hant', const [
          testWebTranslation,
          testCuvsTranslation,
        ]),
        same(testCuvsTranslation),
      );
      expect(
        BibleTranslation.forContentLocale('es', testBundledTranslations),
        same(testRvr1909Translation),
      );
      // No pack in the language: English.
      expect(
        BibleTranslation.forContentLocale('fr', testBundledTranslations),
        same(testWebTranslation),
      );
    });

    test('reference-only packs are never chosen', () {
      expect(
        BibleTranslation.forContentLocale('en', const [testWlcTranslation]),
        isNull,
      );
    });

    test('a full pack that is reference-only is passed over', () {
      const referenceOnlyChinese = BibleTranslation(
        id: 'zh-hant-reference-test',
        localeCode: 'zh-Hant',
        name: 'Synthetic Traditional Chinese reference',
        abbreviation: 'SYN',
        capabilities: ContentPackCapabilities.referenceOnly(),
      );

      expect(
        BibleTranslation.forContentLocale('zh-Hant', const [
          referenceOnlyChinese,
          testCuvsTranslation,
          testWebTranslation,
        ]),
        same(testCuvsTranslation),
      );
    });

    test('a readable pack of only the Old Testament is passed over', () {
      const oldTestamentSpanish = BibleTranslation(
        id: 'es-ot-test',
        localeCode: 'es',
        name: 'Synthetic Spanish Old Testament',
        abbreviation: 'SYN',
        scope: ContentPackScope.ot,
      );

      expect(
        BibleTranslation.forContentLocale('es', const [
          oldTestamentSpanish,
          testWebTranslation,
        ]),
        same(testWebTranslation),
      );
    });

    test('the provider fails when no pack can be read', () async {
      final container = ProviderContainer(
        retry: (_, _) => null,
        overrides: [
          bibleTranslationsProvider.overrideWith(
            (ref) async => const [testWlcTranslation],
          ),
        ],
      );
      addTearDown(container.dispose);

      await expectLater(
        container.read(
          currentBibleTranslationProvider(const Locale('en')).future,
        ),
        throwsA(isA<BibleTranslationUnavailable>()),
      );
    });
  });

  test('the system voice follows the pack language', () {
    expect(BibleTtsEngineSetup.speechLanguageFor('zh-Hans'), 'zh-CN');
    expect(BibleTtsEngineSetup.speechLanguageFor('zh-Hant'), 'zh-TW');
    expect(BibleTtsEngineSetup.speechLanguageFor('en'), 'en-US');
    expect(BibleTtsEngineSetup.speechLanguageFor('es'), 'es-ES');
    expect(BibleTtsEngineSetup.speechLanguageFor('es-MX'), 'es-MX');
  });
}
