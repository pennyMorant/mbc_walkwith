import 'package:drift/drift.dart';
import 'package:sqflite/sqflite.dart' as sqflite;

import '../../../core/content_packs/content_pack_manager.dart';
import '../../../core/database/app_database.dart';
import '../domain/bible_book.dart';
import '../domain/bible_search_result.dart';
import '../domain/bible_translation.dart';
import '../domain/bible_verse.dart';
import '../domain/study_annotation.dart';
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
    for (final fallbackId in const [
      'cuvs',
      'web',
      'cuvt',
    ]) {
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
      throw StateError('Bible content pack "$translationId" contains no books.');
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
    final bookRows = await packDb.query('books', orderBy: 'sort_order ASC');
    final booksById = {
      for (final row in bookRows)
        row['id'] as String: bookFromPackRow(row),
    };

    final tokens = searchTokens(query);
    final candidateRows = await _querySearchCandidates(
      packDb: packDb,
      normalizedQuery: normalizedQuery,
      tokens: tokens,
      candidateLimit: limit * 6,
    );

    final scored = <BibleSearchResult>[];
    for (final row in candidateRows) {
      final verseText = row['text'] as String? ?? '';
      final score = scoreBibleSearchResult(
        normalizedQuery: normalizedQuery,
        tokens: tokens,
        verseText: verseText,
      );
      if (score <= 0) {
        continue;
      }

      final bookId = row['book_id'] as String? ?? '';
      final book = booksById[bookId];
      if (book == null) {
        continue;
      }

      scored.add(
        BibleSearchResult(
          verseId: row['id'] as String? ?? '',
          bookId: bookId,
          bookName: book.nameZh,
          chapter: (row['chapter'] as num?)?.toInt() ?? 0,
          verse: (row['verse'] as num?)?.toInt() ?? 0,
          text: verseText,
          score: score,
          bookSortOrder: book.sortOrder,
        ),
      );
    }

    scored.sort((a, b) {
      final scoreCompare = b.score.compareTo(a.score);
      if (scoreCompare != 0) {
        return scoreCompare;
      }
      final bookCompare = a.bookSortOrder.compareTo(b.bookSortOrder);
      if (bookCompare != 0) {
        return bookCompare;
      }
      final chapterCompare = a.chapter.compareTo(b.chapter);
      if (chapterCompare != 0) {
        return chapterCompare;
      }
      return a.verse.compareTo(b.verse);
    });

    return scored.take(limit).toList(growable: false);
  }

  Future<List<Map<String, Object?>>> _querySearchCandidates({
    required sqflite.Database packDb,
    required String normalizedQuery,
    required List<String> tokens,
    required int candidateLimit,
  }) async {
    final metaRows = await packDb.query(
      'meta',
      columns: const ['value'],
      where: 'key = ?',
      whereArgs: const ['has_fts5'],
      limit: 1,
    );
    final hasFts5 =
        metaRows.isNotEmpty && metaRows.first['value']?.toString() == '1';

    if (hasFts5 && tokens.isNotEmpty) {
      final ftsExpr = tokens
          .map((token) => '"${token.replaceAll('"', '""')}"*')
          .join(' AND ');
      try {
        final rows = await packDb.rawQuery(
          '''
          SELECT v.id, v.book_id, v.chapter, v.verse, v.text
          FROM verses_fts f
          JOIN verses v ON v.rowid = f.rowid
          WHERE verses_fts MATCH ?
          LIMIT ?
          ''',
          [ftsExpr, candidateLimit],
        );
        if (rows.isNotEmpty) {
          return rows;
        }
      } catch (_) {
        // Fall through to SQL LIKE search if FTS query syntax fails.
      }
    }

    final whereClauses = <String>[];
    final whereArgs = <Object?>[];
    if (tokens.length > 1) {
      for (final token in tokens) {
        whereClauses.add('text LIKE ?');
        whereArgs.add('%$token%');
      }
    } else {
      whereClauses.add('text LIKE ?');
      whereArgs.add('%$normalizedQuery%');
    }

    final directMatches = await packDb.query(
      'verses',
      columns: const ['id', 'book_id', 'chapter', 'verse', 'text'],
      where: whereClauses.join(' AND '),
      whereArgs: whereArgs,
      limit: candidateLimit,
    );
    if (directMatches.length >= candidateLimit || normalizedQuery.length < 3) {
      return directMatches;
    }

    // Fallback for fuzzy CJK/phrase queries (e.g. "万事互相效力" matching "万事都互相效力"):
    // query by leading/trailing 2-char anchors so ranker can score ordered coverage.
    final head = normalizedQuery.substring(0, 2);
    final tail = normalizedQuery.substring(normalizedQuery.length - 2);
    final fuzzyMatches = await packDb.query(
      'verses',
      columns: const ['id', 'book_id', 'chapter', 'verse', 'text'],
      where: 'text LIKE ? AND text LIKE ?',
      whereArgs: ['%$head%', '%$tail%'],
      limit: candidateLimit,
    );
    if (fuzzyMatches.isEmpty) {
      return directMatches;
    }

    final seenIds = <String>{};
    final merged = <Map<String, Object?>>[];
    for (final row in [...directMatches, ...fuzzyMatches]) {
      final id = row['id'] as String?;
      if (id != null && seenIds.add(id)) {
        merged.add(row);
      }
    }
    return merged;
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
