import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:path/path.dart' as p;
import 'package:mbc_walkwith/core/content_packs/content_pack_manager.dart';
import 'package:mbc_walkwith/core/content_packs/content_pack_models.dart';
import 'package:mbc_walkwith/core/database/app_database.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/features/bible/data/local_study_repository.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

import 'test_database.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test(
    'extracts bundled cuvs/cuvt/web/rvr1909 packs and queries cleaned verses',
    () async {
      sqfliteFfiInit();
      final tempDir = await Directory.systemTemp.createTemp(
        'mbc_walkwith_content_pack_test_',
      );
      addTearDown(() => tempDir.delete(recursive: true));

      final reporter = LocalAppErrorReporter(logToConsole: false);
      final manager = ContentPackManager(
        rootDirectory: tempDir,
        errorReporter: reporter,
        databaseOpener: (path) => databaseFactoryFfi.openDatabase(
          path,
          options: OpenDatabaseOptions(readOnly: true, singleInstance: false),
        ),
        maxOpenConnections: 2,
      );
      addTearDown(manager.closeAll);

      final database = AppDatabase(openTestDatabaseConnection());
      addTearDown(database.close);

      final repository = LocalStudyRepository(
        database: database,
        contentPackManager: manager,
      );

      final packs = await manager.listPacks(kind: ContentPackKind.bibleText);
      expect(
        packs.map((p) => p.packId),
        containsAll(['cuvs', 'cuvt', 'web', 'rvr1909']),
      );

      final cuvsBooks = await repository.getBibleBooks('cuvs');
      expect(cuvsBooks, hasLength(66));
      expect(cuvsBooks.first.abbreviationZh, '创');

      final gen1 = await repository.getChapterVerses('gen', 1, 'cuvs');
      expect(gen1.first.text, '起初，神创造天地。');

      final gen24 = await repository.getChapterVerses('gen', 24, 'cuvs');
      final v29 = gen24.firstWhere((v) => v.number == 29);
      expect(v29.text, startsWith('利百加有一个哥哥'));

      final webSearch = await repository.searchBibleVerses(
        query: 'beginning God created',
        translationId: 'web',
      );
      expect(webSearch.any((r) => r.verseId == 'gen.1.1'), isTrue);

      final cuvsSearch = await repository.searchBibleVerses(
        query: '神创造天地',
        translationId: 'cuvs',
      );
      expect(cuvsSearch.any((r) => r.verseId == 'gen.1.1'), isTrue);

      // Accents or none, a Spanish search finds the same verses.
      Future<List<String>> spanishSearch(String query) async => [
        for (final result in await repository.searchBibleVerses(
          query: query,
          translationId: 'rvr1909',
        ))
          result.verseId,
      ];
      final withAccent = await spanishSearch('corazón limpio');
      expect(withAccent, contains('psa.51.10'));
      expect(await spanishSearch('corazon limpio'), withAccent);
      expect(await spanishSearch('Jehová es mi pastor'), contains('psa.23.1'));
      expect(
        await spanishSearch('jehova es mi pastor'),
        await spanishSearch('Jehová es mi pastor'),
      );

      // Packs install under the directory the App passed in at startup.
      final installed = await manager.ensureInstalled('cuvs');
      expect(
        installed.path,
        startsWith(p.join(tempDir.path, 'content_packs', 'bible_text')),
      );
      expect(reporter.recentReports, isEmpty);
    },
  );

  test('a pack without a bundled asset is never downloaded', () async {
    final root = await Directory.systemTemp.createTemp('content_pack_test');
    addTearDown(() => root.delete(recursive: true));
    final bundle = _ManifestBundle(
      jsonEncode({
        'packs': [
          {
            'pack_id': 'remote-only',
            'kind': 'bible_text',
            'version': '1',
            'download_urls': ['https://packs.example.test/remote-only.db.gz'],
          },
        ],
      }),
    );
    final manager = ContentPackManager(
      rootDirectory: root,
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      assetBundle: bundle,
    );

    await expectLater(
      manager.ensureInstalled('remote-only'),
      throwsA(
        isA<ContentPackException>().having(
          (error) => error.message,
          'message',
          contains('no bundled asset'),
        ),
      ),
    );
  });

  group('bundled manifest failures', () {
    for (final scenario in <String, String?>{
      'missing': null,
      'not JSON': '{"packs": [',
      'not a JSON object': '["cuvs"]',
    }.entries) {
      test(
        'a ${scenario.key} manifest is reported and fails every lookup',
        () async {
          final bundle = _ManifestBundle(scenario.value);
          final reporter = LocalAppErrorReporter(logToConsole: false);
          final manager = ContentPackManager(
            rootDirectory: Directory.systemTemp,
            errorReporter: reporter,
            assetBundle: bundle,
          );

          await expectLater(
            manager.listPacks(kind: ContentPackKind.bibleText),
            throwsA(isA<ContentPackException>()),
          );
          await expectLater(
            manager.getDescriptor('cuvs'),
            throwsA(isA<ContentPackException>()),
          );
          await expectLater(
            manager.ensureInstalled('cuvs'),
            throwsA(isA<ContentPackException>()),
          );

          // The asset is read once and the failure is reported once.
          expect(bundle.loads, 1);
          expect(reporter.recentReports, hasLength(1));
          expect(
            reporter.recentReports.single.context,
            'loading the bundled content pack manifest',
          );
          expect(reporter.recentReports.single.fatal, isFalse);
        },
      );
    }
  });
}

/// Serves [manifest] as the bundled manifest, or no manifest when null.
class _ManifestBundle extends CachingAssetBundle {
  _ManifestBundle(this.manifest);

  final String? manifest;
  int loads = 0;

  @override
  Future<String> loadString(String key, {bool cache = true}) async {
    loads++;
    final value = manifest;
    if (value == null) {
      throw FlutterError('Unable to load asset: "$key".');
    }
    return value;
  }

  @override
  Future<ByteData> load(String key) {
    throw UnimplementedError('Only the manifest is read in these tests.');
  }
}
