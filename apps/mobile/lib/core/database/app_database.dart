import 'package:drift/drift.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'connection/database_connection.dart';
import 'tables/local_life_tables.dart';
import 'tables/local_sermon_tables.dart';
import 'tables/local_study_tables.dart';
import 'tables/sync_queue_table.dart';

part 'app_database.g.dart';

final appDatabaseProvider = Provider<AppDatabase>((ref) {
  final database = AppDatabase();
  ref.onDispose(database.close);
  return database;
});

@DriftDatabase(
  tables: [
    LocalSermons,
    LocalSermonTopics,
    LocalSermonOutlines,
    LocalSermonReferences,
    LocalSermonProgress,
    LocalLifePosts,
    ReadingProgress,
    StudyNotes,
    StudyBookmarks,
    SyncQueue,
  ],
)
class AppDatabase extends _$AppDatabase {
  AppDatabase([QueryExecutor? executor])
    : super(executor ?? openDatabaseConnection());

  @override
  int get schemaVersion => 18;

  @override
  MigrationStrategy get migration {
    return MigrationStrategy(
      onCreate: (migrator) async {
        await migrator.createAll();
        await _createPerformanceIndexes();
      },
      beforeOpen: (_) async {
        await _createPerformanceIndexes();
      },
      onUpgrade: (migrator, from, to) async {
        if (from < 18) {
          await customStatement(
            'DROP INDEX IF EXISTS idx_local_bible_verses_book_chapter',
          );
          await customStatement(
            'DROP INDEX IF EXISTS idx_local_bible_verse_texts_lookup',
          );
          await customStatement('DROP TABLE IF EXISTS local_bible_verse_texts');
          await customStatement('DROP TABLE IF EXISTS local_bible_verses');
          await customStatement('DROP TABLE IF EXISTS local_bible_translations');
          await customStatement('DROP TABLE IF EXISTS local_bible_books');
          await _createTableIfMissing(migrator, localSermonProgress);
          await _createPerformanceIndexes();
        }
      },
    );
  }

  Future<void> _createTableIfMissing(Migrator migrator, TableInfo table) async {
    if (await _tableExists(table)) {
      return;
    }
    await migrator.createTable(table);
  }

  Future<bool> _tableExists(TableInfo table) async {
    final result = await customSelect(
      'SELECT 1 FROM sqlite_master WHERE type = ? AND name = ? LIMIT 1',
      variables: [
        Variable.withString('table'),
        Variable.withString(table.actualTableName),
      ],
    ).getSingleOrNull();
    return result != null;
  }

  Future<void> _createPerformanceIndexes() async {
    await customStatement(
      'CREATE INDEX IF NOT EXISTS idx_local_sermons_sermon_date '
      'ON local_sermons(sermon_date)',
    );
    await customStatement(
      'CREATE INDEX IF NOT EXISTS idx_local_sermons_speaker '
      'ON local_sermons(speaker)',
    );
    await customStatement(
      'CREATE INDEX IF NOT EXISTS idx_local_sermons_series '
      'ON local_sermons(series)',
    );
    await customStatement(
      'CREATE INDEX IF NOT EXISTS idx_local_sermon_outlines_sermon_position '
      'ON local_sermon_outlines(sermon_id, position)',
    );
    await customStatement(
      'CREATE INDEX IF NOT EXISTS idx_local_sermon_topics_topic '
      'ON local_sermon_topics(topic)',
    );
    await customStatement(
      'CREATE INDEX IF NOT EXISTS idx_local_sermon_references_verse_id '
      'ON local_sermon_references(verse_id)',
    );
    await customStatement(
      'CREATE INDEX IF NOT EXISTS idx_local_sermon_progress_updated_at '
      'ON local_sermon_progress(updated_at)',
    );
    await customStatement(
      'CREATE INDEX IF NOT EXISTS idx_local_life_posts_sort_starts_at '
      'ON local_life_posts(sort, starts_at)',
    );
    await customStatement(
      'CREATE INDEX IF NOT EXISTS idx_local_life_posts_type_starts_at '
      'ON local_life_posts(type, starts_at)',
    );
    await customStatement(
      'CREATE INDEX IF NOT EXISTS idx_sync_queue_entity_created_at '
      'ON sync_queue(entity_type, created_at)',
    );
    await _createStudyAnnotationIndexes();
  }

  Future<void> _createStudyAnnotationIndexes() async {
    await customStatement(
      'CREATE INDEX IF NOT EXISTS idx_study_notes_verse_id '
      'ON study_notes(verse_id)',
    );
    await customStatement(
      'CREATE INDEX IF NOT EXISTS idx_study_bookmarks_verse_id '
      'ON study_bookmarks(verse_id)',
    );
  }
}
