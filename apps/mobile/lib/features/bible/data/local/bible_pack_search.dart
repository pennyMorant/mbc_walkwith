import 'package:sqflite/sqflite.dart' as sqflite;

import '../../domain/bible_search_result.dart';
import 'bible_search_ranker.dart';
import 'study_row_mappers.dart';

/// Searches the verses of one opened Bible content pack and returns the
/// best [limit] matches, ranked by score and then canonical order.
Future<List<BibleSearchResult>> searchBiblePackVerses({
  required sqflite.Database packDb,
  required String query,
  required String normalizedQuery,
  required int limit,
}) async {
  final bookRows = await packDb.query('books', orderBy: 'sort_order ASC');
  final booksById = {
    for (final row in bookRows) row['id'] as String: bookFromPackRow(row),
  };

  final words = searchWords(query);
  final tokens = [for (final terms in words) terms.join()];
  final candidateRows = await _querySearchCandidates(
    packDb: packDb,
    normalizedQuery: normalizedQuery,
    words: words,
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
  required List<List<String>> words,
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

  if (hasFts5 && words.isNotEmpty) {
    final ftsExpr = words.map(_ftsPhrase).join(' AND ');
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
    } on sqflite.DatabaseException {
      // Some searches are not valid FTS syntax; the LIKE search below still
      // answers them.
    }
  }

  final whereClauses = <String>[];
  final whereArgs = <Object?>[];
  if (words.length > 1) {
    for (final terms in words) {
      whereClauses.add('(text LIKE ? OR text LIKE ?)');
      whereArgs.addAll(['%${terms.join()}%', _likePattern(terms)]);
    }
  } else {
    whereClauses.add('(text LIKE ? OR text LIKE ?)');
    whereArgs.addAll([
      '%$normalizedQuery%',
      _likePattern(words.isEmpty ? [normalizedQuery] : words.first),
    ]);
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

/// One word as an FTS5 phrase of its [terms]. Its last term also matches the
/// words it begins, except the lone letter after an apostrophe: "God's" must
/// not find "God said".
String _ftsPhrase(List<String> terms) {
  final wholeWord = terms.length > 1 && terms.last.length == 1;
  return '"${terms.join(' ')}"${wholeWord ? '' : '*'}';
}

/// One word for `LIKE`, any one character between its [terms]: the texts
/// write an apostrophe as ' or ’.
String _likePattern(List<String> terms) => '%${terms.join('_')}%';
