import '../domain/bible_book.dart';
import '../domain/bible_search_result.dart';
import '../domain/bible_translation.dart';
import '../domain/bible_verse.dart';
import '../domain/reading_progress_entry.dart';
import '../domain/study_annotation.dart';

abstract class StudyRepository {
  /// The Bible text translations the App ships, in manifest order.
  Future<List<BibleTranslation>> listBibleTranslations();

  Future<List<BibleBook>> getBibleBooks(String translationId);

  Future<BibleBook> getBibleBook(String bookId, String translationId);

  Future<List<BibleVerse>> getChapterVerses(
    String bookId,
    int chapter,
    String translationId,
  );

  Future<List<BibleSearchResult>> searchBibleVerses({
    required String query,
    required String translationId,
    int limit = 30,
  });

  // Progress and annotations are kept per account on this device; see
  // `localAccountKeyProvider`.

  Future<ReadingProgressEntry> getReadingProgress({
    required String accountKey,
    required String translationId,
  });

  Future<void> saveReadingProgress({
    required String accountKey,
    required String bookId,
    required int chapter,
    String? verseId,
  });

  Future<Map<String, StudyVerseAnnotation>> getChapterAnnotations({
    required String accountKey,
    required String bookId,
    required int chapter,
  });

  Future<void> saveVerseNote({
    required String accountKey,
    required String verseId,
    required String noteText,
  });

  Future<void> setVerseHighlight({
    required String accountKey,
    required String verseId,
    required String? highlightColor,
  });

  Future<void> setVerseBookmark({
    required String accountKey,
    required String verseId,
    required bool isBookmarked,
  });
}
