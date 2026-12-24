import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_client.dart';
import '../../../core/config/app_config.dart';
import '../../../core/database/app_database.dart';
import '../../../core/localization/app_content_locale.dart';
import '../domain/sermon.dart';
import '../domain/sermon_discovery_facets.dart';
import '../domain/sermon_list_request.dart';
import 'cached_sermons_repository.dart';
import 'local/sermons_local_data_source.dart';
import 'remote/api_sermons_remote_data_source.dart';
import 'remote/mock_sermons_remote_data_source.dart';
import 'remote/sermons_remote_data_source.dart';
import 'sermons_repository_contract.dart';

export 'cached_sermons_repository.dart';
export 'remote_sermons_repository.dart';
export 'sermons_repository_contract.dart';

final sermonsRemoteDataSourceProvider = Provider<SermonsRemoteDataSource>((
  ref,
) {
  final config = ref.watch(appConfigProvider);
  if (config.useMockRemoteData) {
    return MockSermonsRemoteDataSource();
  }
  return ApiSermonsRemoteDataSource(apiClient: ref.watch(apiClientProvider));
});

final sermonsLocalDataSourceProvider = Provider<SermonsLocalDataSource>((ref) {
  return SermonsLocalDataSource(database: ref.watch(appDatabaseProvider));
});

final sermonsRepositoryProvider = Provider<SermonsRepository>((ref) {
  return CachedSermonsRepository(
    remoteDataSource: ref.watch(sermonsRemoteDataSourceProvider),
    localDataSource: ref.watch(sermonsLocalDataSourceProvider),
    contentLocale: ref.contentLocaleReader(),
  );
});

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

class SermonRecommendationRequest {
  const SermonRecommendationRequest({
    required this.bookId,
    required this.chapter,
    this.verseId,
    this.limit = 3,
  });

  final String bookId;
  final int chapter;
  final String? verseId;
  final int limit;

  @override
  bool operator ==(Object other) {
    return identical(this, other) ||
        other is SermonRecommendationRequest &&
            runtimeType == other.runtimeType &&
            bookId == other.bookId &&
            chapter == other.chapter &&
            verseId == other.verseId &&
            limit == other.limit;
  }

  @override
  int get hashCode => Object.hash(bookId, chapter, verseId, limit);
}
