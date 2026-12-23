import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:path/path.dart' as p;
import 'package:mbc_walkwith/core/content_packs/content_pack_manager.dart';
import 'package:mbc_walkwith/core/content_packs/content_pack_models.dart';
import 'package:mbc_walkwith/core/database/app_database.dart';
import 'package:mbc_walkwith/features/study/data/local_study_repository.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

import 'test_database.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test(
    'extracts bundled cuvs/cuvt/web packs and queries cleaned verses',
    () async {
      sqfliteFfiInit();
      final tempDir = await Directory.systemTemp.createTemp(
        'mbc_walkwith_content_pack_test_',
      );
      addTearDown(() => tempDir.delete(recursive: true));

      final manager = ContentPackManager(
        rootDirectory: tempDir,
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
      expect(packs.map((p) => p.packId), containsAll(['cuvs', 'cuvt', 'web']));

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

      // Packs install under the directory the App passed in at startup.
      final installed = await manager.ensureInstalled('cuvs');
      expect(
        installed.path,
        startsWith(p.join(tempDir.path, 'content_packs', 'bible_text')),
      );
    },
  );
}
