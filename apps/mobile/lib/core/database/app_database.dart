import 'package:drift/drift.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'connection/database_connection.dart';
import 'tables/local_life_tables.dart';
import 'tables/local_sermon_tables.dart';
import 'tables/local_study_tables.dart';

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
  ],
)
class AppDatabase extends _$AppDatabase {
  AppDatabase([QueryExecutor? executor])
    : super(executor ?? openDatabaseConnection());

  @override
  int get schemaVersion => 19;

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
      // Older installs are not migrated: every local table is either a cache
      // or per-device study data, so an older schema is rebuilt from scratch.
      onUpgrade: (migrator, from, to) async {
        await _dropAllTables();
        await migrator.createAll();
        await _createPerformanceIndexes();
      },
    );
  }

  Future<void> _dropAllTables() async {
    final rows = await customSelect(
      "SELECT type, name FROM sqlite_master "
      "WHERE type IN ('table', 'index') AND name NOT LIKE 'sqlite_%'",
    ).get();
    for (final row in rows.where((row) => row.read<String>('type') == 'index')) {
      await customStatement('DROP INDEX IF EXISTS "${row.read<String>('name')}"');
    }
    for (final row in rows.where((row) => row.read<String>('type') == 'table')) {
      await customStatement('DROP TABLE IF EXISTS "${row.read<String>('name')}"');
    }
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
      'CREATE INDEX IF NOT EXISTS idx_local_sermon_progress_account_updated_at '
      'ON local_sermon_progress(account_key, updated_at)',
    );
    await customStatement(
      'CREATE INDEX IF NOT EXISTS idx_local_life_posts_sort_starts_at '
      'ON local_life_posts(sort, starts_at)',
    );
    await customStatement(
      'CREATE INDEX IF NOT EXISTS idx_local_life_posts_type_starts_at '
      'ON local_life_posts(type, starts_at)',
    );
  }
}
