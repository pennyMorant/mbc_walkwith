import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/content_packs/content_pack_providers.dart';
import '../../../core/database/app_database.dart';
import '../../../core/identity/local_account_key.dart';
import '../../../core/providers/provider_cache_window.dart';
import '../domain/bible_book.dart';
import '../domain/bible_search_result.dart';
import '../domain/bible_translation.dart';
import '../domain/bible_verse.dart';
import '../domain/study_annotation.dart';
import 'local_study_repository.dart';
import 'study_repository_contract.dart';

/// How long the reader's book and chapter text stay after the reader stops
/// watching them: moving back and forth between chapters, and the
/// adjacent-chapter prefetch, reuse them instead of reopening the pack.
const bibleReaderCacheWindow = Duration(minutes: 5);

final studyRepositoryProvider = Provider<StudyRepository>((ref) {
  return LocalStudyRepository(
    database: ref.watch(appDatabaseProvider),
    contentPackManager: ref.watch(contentPackManagerProvider),
  );
});

/// Kept alive: the Bible translations in the bundled pack manifest, which
/// cannot change while the App runs.
final bibleTranslationsProvider = FutureProvider<List<BibleTranslation>>((ref) {
  return ref.watch(studyRepositoryProvider).listBibleTranslations();
});

/// Kept alive: one small, immutable list per translation from the local
/// content pack, and the Study tab shows it all the time.
final bibleBooksProvider = FutureProvider.family<List<BibleBook>, String>((
  ref,
  translationId,
) {
  return ref.watch(studyRepositoryProvider).getBibleBooks(translationId);
});

final bibleBookProvider = FutureProvider.autoDispose
    .family<BibleBook, BibleBookRequest>((ref, request) {
      ref.keepAliveFor(bibleReaderCacheWindow);
      return ref
          .watch(studyRepositoryProvider)
          .getBibleBook(request.bookId, request.translationId);
    });

final bibleChapterVersesProvider = FutureProvider.autoDispose
    .family<List<BibleVerse>, BibleChapterRequest>((ref, request) {
      ref.keepAliveFor(bibleReaderCacheWindow);
      return ref
          .watch(studyRepositoryProvider)
          .getChapterVerses(
            request.bookId,
            request.chapter,
            request.translationId,
          );
    });

final readingProgressProvider = FutureProvider.autoDispose
    .family<ReadingProgressEntry, String>((ref, translationId) async {
      final repository = ref.watch(studyRepositoryProvider);
      final accountKey = await ref.watch(localAccountKeyProvider.future);
      return repository.getReadingProgress(
        accountKey: accountKey,
        translationId: translationId,
      );
    });

final bibleSearchProvider = FutureProvider.autoDispose
    .family<List<BibleSearchResult>, BibleSearchRequest>((ref, request) {
      return ref
          .watch(studyRepositoryProvider)
          .searchBibleVerses(
            query: request.query,
            translationId: request.translationId,
            limit: request.limit,
          );
    });

final studyAnnotationsProvider = FutureProvider.autoDispose
    .family<Map<String, StudyVerseAnnotation>, StudyAnnotationsRequest>((
      ref,
      request,
    ) async {
      final repository = ref.watch(studyRepositoryProvider);
      final accountKey = await ref.watch(localAccountKeyProvider.future);
      return repository.getChapterAnnotations(
        accountKey: accountKey,
        bookId: request.bookId,
        chapter: request.chapter,
      );
    });
