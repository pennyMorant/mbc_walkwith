import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/providers/provider_cache_window.dart';
import '../data/study_repository.dart';
import '../domain/bible_book.dart';
import '../domain/bible_requests.dart';
import '../domain/bible_translation.dart';
import '../domain/bible_verse.dart';

/// How long the reader's book and chapter text stay after the reader stops
/// watching them: moving back and forth between chapters, and the
/// adjacent-chapter prefetch, reuse them instead of reopening the pack.
const bibleReaderCacheWindow = Duration(minutes: 5);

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
