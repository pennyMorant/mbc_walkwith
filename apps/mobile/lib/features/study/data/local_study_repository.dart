import 'package:drift/drift.dart';
import 'package:sqflite/sqflite.dart' as sqflite;

import '../../../core/content_packs/content_pack_manager.dart';
import '../../../core/database/app_database.dart';
import '../domain/bible_book.dart';
import '../domain/bible_search_result.dart';
import '../domain/bible_translation.dart';
import '../domain/bible_verse.dart';
import '../domain/study_annotation.dart';
import 'local/bible_pack_search.dart';
import 'local/bible_search_ranker.dart';
import 'local/study_annotation_store.dart';
import 'local/study_row_mappers.dart';
import 'study_repository_contract.dart';

class LocalStudyRepository implements StudyRepository {
  const LocalStudyRepository({
    required this.database,
    required this.contentPackManager,
  });

  final AppDatabase database;
  final ContentPackManager contentPackManager;

  StudyAnnotationStore get _annotationStore => StudyAnnotationStore(database);

  Future<sqflite.Database> _openPack(String translationId) async {
    final descriptor = await contentPackManager.getDescriptor(translationId);
    if (descriptor != null) {
      return contentPackManager.openReadOnly(descriptor.packId);
    }
    // Fall back to default bundled packs if a requested pack (e.g. rvr1909 before upload)
    // is not yet present in the manifest.
    for (final fallbackId in const ['cuvs', 'web', 'cuvt']) {
      final fallback = await contentPackManager.getDescriptor(fallbackId);
      if (fallback != null) {
        return contentPackManager.openReadOnly(fallback.packId);
      }
    }
    throw StateError('No Bible content packs are available.');
  }

  @override
  Future<List<BibleBook>> getBibleBooks(String translationId) async {
    final packDb = await _openPack(translationId);
    final rows = await packDb.query('books', orderBy: 'sort_order ASC');
    return rows.map(bookFromPackRow).toList(growable: false);
  }

  @override
  Future<BibleBook> getBibleBook(String bookId, String translationId) async {
    final packDb = await _openPack(translationId);
    final rows = await packDb.query(
      'books',
      where: 'id = ?',
      whereArgs: [bookId],
      limit: 1,
    );
    if (rows.isNotEmpty) {
      return bookFromPackRow(rows.first);
    }

    final romRows = await packDb.query(
      'books',
      where: 'id = ?',
      whereArgs: ['rom'],
      limit: 1,
    );
    if (romRows.isNotEmpty) {
      return bookFromPackRow(romRows.first);
    }

    final firstRows = await packDb.query(
      'books',
      orderBy: 'sort_order ASC',
      limit: 1,
    );
    if (firstRows.isEmpty) {
      throw StateError(
        'Bible content pack "$translationId" contains no books.',
      );
    }
    return bookFromPackRow(firstRows.first);
  }

  @override
  Future<List<BibleVerse>> getChapterVerses(
    String bookId,
    int chapter,
    String translationId,
  ) async {
    final packDb = await _openPack(translationId);
    final rows = await packDb.query(
      'verses',
      columns: const ['id', 'verse', 'text'],
      where: 'book_id = ? AND chapter = ?',
      whereArgs: [bookId, chapter],
      orderBy: 'verse ASC',
    );
    return rows.map(verseFromPackRow).toList(growable: false);
  }

  @override
  Future<List<BibleVerse>> getCurrentChapter() {
    return getChapterVerses('rom', 8, BibleTranslation.cuvs.id);
  }

  @override
  Future<List<BibleSearchResult>> searchBibleVerses({
    required String query,
    required String translationId,
    int limit = 30,
  }) async {
    final normalizedQuery = normalizeSearchText(query);
    if (normalizedQuery.length < 2) {
      return const [];
    }

    final packDb = await _openPack(translationId);
    return searchBiblePackVerses(
      packDb: packDb,
      query: query,
      normalizedQuery: normalizedQuery,
      limit: limit,
    );
  }

  @override
  Future<ReadingProgressEntry> getReadingProgress({
    required String accountKey,
    required String translationId,
  }) async {
    final query = database.select(database.readingProgress)
      ..where((progress) => progress.accountKey.equals(accountKey))
      ..limit(1);
    final row = await query.getSingleOrNull();
    final bookId = row?.bookId ?? 'rom';
    final chapter = row?.chapter ?? 8;
    final book = await getBibleBook(bookId, translationId);

    return ReadingProgressEntry(
      book: book,
      chapter: chapter,
      verseId: row?.verseId,
    );
  }

  @override
  Future<void> saveReadingProgress({
    required String accountKey,
    required String bookId,
    required int chapter,
    String? verseId,
  }) async {
    await database
        .into(database.readingProgress)
        .insertOnConflictUpdate(
          ReadingProgressCompanion.insert(
            accountKey: accountKey,
            bookId: bookId,
            chapter: chapter,
            verseId: Value(verseId),
            updatedAt: DateTime.now().toUtc(),
          ),
        );
  }

  @override
  Future<Map<String, StudyVerseAnnotation>> getChapterAnnotations({
    required String accountKey,
    required String bookId,
    required int chapter,
  }) {
    return _annotationStore.getChapterAnnotations(
      accountKey: accountKey,
      bookId: bookId,
      chapter: chapter,
    );
  }

  @override
  Future<void> saveVerseNote({
    required String accountKey,
    required String verseId,
    required String noteText,
  }) {
    return _annotationStore.saveVerseNote(
      accountKey: accountKey,
      verseId: verseId,
      noteText: noteText,
    );
  }

  @override
  Future<void> setVerseHighlight({
    required String accountKey,
    required String verseId,
    required String? highlightColor,
  }) {
    return _annotationStore.setVerseHighlight(
      accountKey: accountKey,
      verseId: verseId,
      highlightColor: highlightColor,
    );
  }

  @override
  Future<void> setVerseBookmark({
    required String accountKey,
    required String verseId,
    required bool isBookmarked,
  }) {
    return _annotationStore.setVerseBookmark(
      accountKey: accountKey,
      verseId: verseId,
      isBookmarked: isBookmarked,
    );
  }
}
