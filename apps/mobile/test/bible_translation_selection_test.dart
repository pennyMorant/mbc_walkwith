import 'dart:io';
import 'dart:ui';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/content_packs/content_pack_manager.dart';
import 'package:mbc_walkwith/core/content_packs/content_pack_models.dart';
import 'package:mbc_walkwith/core/database/app_database.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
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

    test('a Spanish App reads the English pack, named as that pack', () async {
      final translation = await container.read(
        currentBibleTranslationProvider(const Locale('es')).future,
      );

      expect(translation.id, 'web');
      expect(translation.name, 'World English Bible');
      expect(translation.abbreviation, 'WEB');
      expect(translation.localeCode, 'en');
      expect(translation.usesEnglishNames, isTrue);

      final genesis = await repository.getChapterVerses(
        'gen',
        1,
        translation.id,
      );
      expect(genesis.first.text, startsWith('In the beginning'));
      // The system voice reads the pack's language, not the App's.
      expect(
        BibleTtsEngineSetup.speechLanguageFor(translation.localeCode),
        'en-US',
      );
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
      // Hebrew is a reference pack for the parallel, not a reading one.
      expect(await idFor(const Locale('he')), 'web');
    });

    test('a translation the manifest does not have is an error', () async {
      await expectLater(
        repository.getChapterVerses('gen', 1, 'rvr1909'),
        throwsA(isA<ContentPackException>()),
      );
      await expectLater(
        repository.getBibleBooks('rvr1909'),
        throwsA(isA<ContentPackException>()),
      );
    });
  });

  group('BibleTranslation.forContentLocale', () {
    const spanish = BibleTranslation(
      id: 'rvr-test',
      localeCode: 'es',
      name: 'Synthetic Spanish',
      abbreviation: 'SYN',
    );

    test('a pack in the App language is preferred once it ships', () {
      final translation = BibleTranslation.forContentLocale('es', [
        ...testBundledTranslations,
        spanish,
      ]);

      expect(translation, same(spanish));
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
      // No pack in the language: English.
      expect(
        BibleTranslation.forContentLocale('es', testBundledTranslations),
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
