import 'dart:io';

import 'package:drift_sqflite/drift_sqflite.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/database/app_database.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

void main() {
  test('an older schema is rebuilt with account-scoped study tables', () async {
    sqfliteFfiInit();
    databaseFactory = databaseFactoryFfi;

    final tempDir = await Directory.systemTemp.createTemp(
      'mbc_walkwith_migration_test_',
    );
    addTearDown(() => tempDir.delete(recursive: true));
    final path = '${tempDir.path}/v17_upgrade.sqlite';
    await _createVersion17Database(path);

    final database = AppDatabase(
      SqfliteQueryExecutor(path: path, singleInstance: false),
    );
    addTearDown(database.close);

    final version = await database
        .customSelect('PRAGMA user_version')
        .getSingle()
        .then((row) => row.data.values.single);
    expect(version, 20);

    final tables = await _tableNames(database);
    expect(tables, isNot(contains('local_bible_books')));
    expect(tables, isNot(contains('local_bible_verses')));
    expect(tables, isNot(contains('local_bible_verse_texts')));
    expect(tables, isNot(contains('sync_queue')));
    expect(
      tables,
      containsAll({
        'local_sermons',
        'local_sermon_progress',
        'local_life_posts',
        'reading_progress',
        'study_notes',
        'study_bookmarks',
      }),
    );
    for (final table in [
      'reading_progress',
      'study_notes',
      'study_bookmarks',
      'local_sermon_progress',
    ]) {
      expect(await _columnNames(database, table), contains('account_key'));
    }

    // The Life content cache keeps each post's registration settings.
    expect(
      await _columnNames(database, 'local_life_posts'),
      containsAll({
        'registration_enabled',
        'registration_capacity',
        'registration_deadline',
        'registration_allow_cancellation',
        'registration_max_party_size',
      }),
    );

    // Cached sermons are dropped with the old schema and refetched.
    expect(await database.select(database.localSermons).get(), isEmpty);

    final indexes = await _indexNames(database);
    expect(
      indexes,
      containsAll({
        'idx_local_sermons_sermon_date',
        'idx_local_sermons_speaker',
        'idx_local_sermons_series',
        'idx_local_sermon_outlines_sermon_position',
        'idx_local_sermon_topics_topic',
        'idx_local_sermon_references_verse_id',
        'idx_local_sermon_progress_account_updated_at',
        'idx_local_life_posts_sort_starts_at',
        'idx_local_life_posts_type_starts_at',
      }),
    );
    expect(indexes, isNot(contains('idx_sync_queue_entity_created_at')));
  });
}

Future<Set<String>> _columnNames(AppDatabase database, String table) async {
  final rows = await database.customSelect('PRAGMA table_info($table)').get();
  return rows.map((row) => row.data['name']).whereType<String>().toSet();
}

Future<Set<String>> _tableNames(AppDatabase database) async {
  final rows = await database
      .customSelect("SELECT name FROM sqlite_master WHERE type = 'table'")
      .get();
  return rows.map((row) => row.data['name']).whereType<String>().toSet();
}

Future<Set<String>> _indexNames(AppDatabase database) async {
  final rows = await database
      .customSelect(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%'",
      )
      .get();
  return rows.map((row) => row.data['name']).whereType<String>().toSet();
}

Future<void> _createVersion17Database(String path) async {
  final raw = await databaseFactoryFfi.openDatabase(
    path,
    options: OpenDatabaseOptions(singleInstance: false),
  );
  try {
    for (final statement in _v17Schema) {
      await raw.execute(statement);
    }
  } finally {
    await raw.close();
  }
}

const _v17Schema = [
  '''
CREATE TABLE local_bible_books (
  id TEXT NOT NULL PRIMARY KEY,
  testament TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  name_zh TEXT NOT NULL,
  name_zh_hant TEXT NOT NULL DEFAULT '',
  name_en TEXT NOT NULL,
  abbreviation_zh TEXT NOT NULL DEFAULT '',
  abbreviation_zh_hant TEXT NOT NULL DEFAULT '',
  abbreviation_en TEXT NOT NULL DEFAULT '',
  chapter_count INTEGER NOT NULL,
  sort_order INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
)
''',
  '''
CREATE TABLE local_bible_translations (
  id TEXT NOT NULL PRIMARY KEY,
  locale_code TEXT NOT NULL,
  name TEXT NOT NULL,
  abbreviation TEXT NOT NULL,
  copyright_status TEXT NOT NULL,
  source_url TEXT NOT NULL,
  updated_at INTEGER NOT NULL
)
''',
  '''
CREATE TABLE local_bible_verses (
  id TEXT NOT NULL PRIMARY KEY,
  book_id TEXT NOT NULL,
  chapter INTEGER NOT NULL,
  verse INTEGER NOT NULL,
  text_zh TEXT NOT NULL,
  text_en TEXT,
  has_lexicon INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
)
''',
  '''
CREATE TABLE local_bible_verse_texts (
  id TEXT NOT NULL PRIMARY KEY,
  version_id TEXT NOT NULL,
  verse_id TEXT NOT NULL,
  book_id TEXT NOT NULL,
  chapter INTEGER NOT NULL,
  verse INTEGER NOT NULL,
  text TEXT NOT NULL,
  updated_at INTEGER NOT NULL
)
''',
  '''
CREATE TABLE local_sermons (
  id TEXT NOT NULL PRIMARY KEY,
  title TEXT NOT NULL,
  speaker TEXT NOT NULL,
  sermon_date INTEGER NOT NULL,
  series TEXT,
  primary_reference TEXT,
  duration_seconds INTEGER NOT NULL,
  summary TEXT,
  transcript_text TEXT,
  transcript_source TEXT,
  transcript_updated_at TEXT,
  audio_url TEXT,
  audio_url_expires_at INTEGER,
  thumbnail_url TEXT,
  updated_at INTEGER NOT NULL
)
''',
  '''
INSERT INTO local_sermons (
  id, title, speaker, sermon_date, duration_seconds, updated_at
) VALUES (
  'cached-sermon', 'Cached sermon', 'Pastor', 0, 1800, 0
)
''',
  '''
CREATE TABLE local_sermon_outlines (
  id TEXT NOT NULL PRIMARY KEY,
  sermon_id TEXT NOT NULL REFERENCES local_sermons (id),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  start_seconds INTEGER NOT NULL,
  position INTEGER NOT NULL
)
''',
  '''
CREATE TABLE local_sermon_topics (
  sermon_id TEXT NOT NULL REFERENCES local_sermons (id),
  topic TEXT NOT NULL,
  position INTEGER NOT NULL,
  PRIMARY KEY (sermon_id, topic)
)
''',
  '''
CREATE TABLE local_sermon_references (
  id TEXT NOT NULL PRIMARY KEY,
  sermon_id TEXT NOT NULL REFERENCES local_sermons (id),
  verse_id TEXT NOT NULL,
  reference_text TEXT NOT NULL,
  note TEXT,
  start_seconds INTEGER
)
''',
  '''
CREATE TABLE local_life_posts (
  id TEXT NOT NULL PRIMARY KEY,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  starts_at INTEGER,
  ends_at INTEGER,
  visibility TEXT NOT NULL,
  image_url TEXT,
  updated_at INTEGER NOT NULL,
  meta TEXT NOT NULL DEFAULT '',
  icon_name TEXT NOT NULL DEFAULT 'church',
  cta_label TEXT,
  cta_url TEXT,
  status TEXT,
  sort INTEGER NOT NULL DEFAULT 0
)
''',
  '''
CREATE TABLE reading_progress (
  id TEXT NOT NULL PRIMARY KEY,
  book_id TEXT NOT NULL,
  chapter INTEGER NOT NULL,
  verse_id TEXT,
  updated_at INTEGER NOT NULL
)
''',
  '''
CREATE TABLE study_notes (
  id TEXT NOT NULL PRIMARY KEY,
  verse_id TEXT NOT NULL,
  note_text TEXT NOT NULL,
  highlight_color TEXT,
  dirty INTEGER NOT NULL DEFAULT 0,
  deleted INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
)
''',
  '''
CREATE TABLE study_bookmarks (
  id TEXT NOT NULL PRIMARY KEY,
  verse_id TEXT NOT NULL,
  dirty INTEGER NOT NULL DEFAULT 0,
  deleted INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
)
''',
  '''
CREATE TABLE sync_queue (
  id TEXT NOT NULL PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at INTEGER NOT NULL
)
''',
  'PRAGMA user_version = 17',
];
