import 'package:drift/drift.dart';

/// The last chapter each account read.
class ReadingProgress extends Table {
  TextColumn get accountKey => text()();
  TextColumn get bookId => text()();
  IntColumn get chapter => integer()();
  TextColumn get verseId => text().nullable()();
  DateTimeColumn get updatedAt => dateTime()();

  @override
  Set<Column<Object>> get primaryKey => {accountKey};
}

/// Private verse notes and highlights, one row per account and verse.
class StudyNotes extends Table {
  TextColumn get accountKey => text()();
  TextColumn get verseId => text()();
  TextColumn get noteText => text()();
  TextColumn get highlightColor => text().nullable()();
  DateTimeColumn get updatedAt => dateTime()();

  @override
  Set<Column<Object>> get primaryKey => {accountKey, verseId};
}

class StudyBookmarks extends Table {
  TextColumn get accountKey => text()();
  TextColumn get verseId => text()();
  DateTimeColumn get updatedAt => dateTime()();

  @override
  Set<Column<Object>> get primaryKey => {accountKey, verseId};
}
