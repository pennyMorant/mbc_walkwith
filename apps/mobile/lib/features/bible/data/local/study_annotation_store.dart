import 'package:drift/drift.dart';

import '../../../../core/database/app_database.dart';
import '../../domain/study_annotation.dart';

/// Private notes, highlights and bookmarks, kept per account on this device.
class StudyAnnotationStore {
  const StudyAnnotationStore(this.database);

  final AppDatabase database;

  Future<Map<String, StudyVerseAnnotation>> getChapterAnnotations({
    required String accountKey,
    required String bookId,
    required int chapter,
  }) async {
    final versePrefix = '$bookId.$chapter.%';
    final notesQuery = database.select(database.studyNotes)
      ..where((note) => note.accountKey.equals(accountKey))
      ..where((note) => note.verseId.like(versePrefix));
    final bookmarkQuery = database.select(database.studyBookmarks)
      ..where((bookmark) => bookmark.accountKey.equals(accountKey))
      ..where((bookmark) => bookmark.verseId.like(versePrefix));

    final notes = await notesQuery.get();
    final bookmarks = await bookmarkQuery.get();
    final annotations = <String, StudyVerseAnnotation>{};

    for (final note in notes) {
      annotations[note.verseId] = StudyVerseAnnotation(
        verseId: note.verseId,
        noteText: note.noteText,
        highlightColor: note.highlightColor,
      );
    }

    for (final bookmark in bookmarks) {
      final existing = annotations[bookmark.verseId];
      annotations[bookmark.verseId] =
          existing?.copyWith(isBookmarked: true) ??
          StudyVerseAnnotation(verseId: bookmark.verseId, isBookmarked: true);
    }

    return annotations;
  }

  Future<void> saveVerseNote({
    required String accountKey,
    required String verseId,
    required String noteText,
  }) async {
    final existing = await _studyNote(accountKey, verseId);
    await _writeStudyNote(
      accountKey: accountKey,
      verseId: verseId,
      noteText: noteText.trim(),
      highlightColor: existing?.highlightColor,
    );
  }

  Future<void> setVerseHighlight({
    required String accountKey,
    required String verseId,
    required String? highlightColor,
  }) async {
    final existing = await _studyNote(accountKey, verseId);
    await _writeStudyNote(
      accountKey: accountKey,
      verseId: verseId,
      noteText: existing?.noteText ?? '',
      highlightColor: highlightColor,
    );
  }

  Future<void> setVerseBookmark({
    required String accountKey,
    required String verseId,
    required bool isBookmarked,
  }) async {
    if (!isBookmarked) {
      await (database.delete(database.studyBookmarks)..where(
            (bookmark) =>
                bookmark.accountKey.equals(accountKey) &
                bookmark.verseId.equals(verseId),
          ))
          .go();
      return;
    }
    await database
        .into(database.studyBookmarks)
        .insertOnConflictUpdate(
          StudyBookmarksCompanion.insert(
            accountKey: accountKey,
            verseId: verseId,
            updatedAt: DateTime.now().toUtc(),
          ),
        );
  }

  Future<StudyNote?> _studyNote(String accountKey, String verseId) {
    final query = database.select(database.studyNotes)
      ..where((note) => note.accountKey.equals(accountKey))
      ..where((note) => note.verseId.equals(verseId))
      ..limit(1);
    return query.getSingleOrNull();
  }

  /// Saves the note and highlight together; a verse with neither is removed.
  Future<void> _writeStudyNote({
    required String accountKey,
    required String verseId,
    required String noteText,
    required String? highlightColor,
  }) async {
    final isEmpty =
        noteText.trim().isEmpty &&
        (highlightColor == null || highlightColor.isEmpty);
    if (isEmpty) {
      await (database.delete(database.studyNotes)..where(
            (note) =>
                note.accountKey.equals(accountKey) &
                note.verseId.equals(verseId),
          ))
          .go();
      return;
    }
    await database
        .into(database.studyNotes)
        .insertOnConflictUpdate(
          StudyNotesCompanion.insert(
            accountKey: accountKey,
            verseId: verseId,
            noteText: noteText,
            highlightColor: Value(highlightColor),
            updatedAt: DateTime.now().toUtc(),
          ),
        );
  }
}
