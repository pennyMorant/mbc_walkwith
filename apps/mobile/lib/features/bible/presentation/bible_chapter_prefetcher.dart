import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../application/bible_text_providers.dart';
import '../domain/bible_book.dart';
import '../domain/bible_requests.dart';

class BibleChapterPrefetcher {
  final _prefetchedChapterKeys = <String>{};

  void prefetchAdjacent({
    required WidgetRef ref,
    required BibleBook book,
    required int chapter,
    required String translationId,
  }) {
    final chapters = [
      if (chapter > 1) chapter - 1,
      if (chapter < book.chapterCount) chapter + 1,
    ];

    for (final adjacentChapter in chapters) {
      final key = '$translationId:${book.id}:$adjacentChapter';
      if (!_prefetchedChapterKeys.add(key)) {
        continue;
      }

      // A prefetch failure stays in the provider, and the reader shows it
      // with a retry if the member opens that chapter, so it is not handled
      // here.
      ref
          .read(
            bibleChapterVersesProvider(
              BibleChapterRequest(
                bookId: book.id,
                chapter: adjacentChapter,
                translationId: translationId,
              ),
            ).future,
          )
          .ignore();
    }
  }
}
