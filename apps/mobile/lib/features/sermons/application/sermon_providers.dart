import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/localization/app_content_locale.dart';
import '../data/sermons_repository.dart';
import '../domain/sermon.dart';
import '../domain/sermon_discovery_facets.dart';
import '../domain/sermon_list_request.dart';
import '../domain/sermon_recommendation_request.dart';

// Sermons come in the App's language: the list, detail and recommendation
// providers refresh in a new one (see refreshOnContentLocaleChange). The
// discovery facets are not localized.

final sermonsProvider = StreamProvider.autoDispose
    .family<List<Sermon>, SermonListRequest>((ref, request) {
      ref.refreshOnContentLocaleChange();
      return ref
          .watch(sermonsRepositoryProvider)
          .watchSermons(request: request);
    });

final recentSermonsProvider = StreamProvider.autoDispose<List<Sermon>>((ref) {
  ref.refreshOnContentLocaleChange();
  return ref.watch(sermonsRepositoryProvider).watchSermons();
});

final sermonDiscoveryFacetsProvider =
    FutureProvider.autoDispose<SermonDiscoveryFacets>((ref) {
      return ref.watch(sermonsRepositoryProvider).getDiscoveryFacets();
    });

final sermonByIdProvider = StreamProvider.autoDispose.family<Sermon?, String>((
  ref,
  sermonId,
) {
  ref.refreshOnContentLocaleChange();
  return ref.watch(sermonsRepositoryProvider).watchSermonById(sermonId);
});

final recommendedSermonsProvider = FutureProvider.autoDispose
    .family<List<Sermon>, SermonRecommendationRequest>((ref, request) {
      ref.refreshOnContentLocaleChange();
      return ref
          .watch(sermonsRepositoryProvider)
          .getRecommendedSermons(
            bookId: request.bookId,
            chapter: request.chapter,
            verseId: request.verseId,
            limit: request.limit,
          );
    });
