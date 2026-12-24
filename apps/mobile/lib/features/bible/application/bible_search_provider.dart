import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/study_repository.dart';
import '../domain/bible_requests.dart';
import '../domain/bible_search_result.dart';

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
