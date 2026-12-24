import '../../../core/api/api_error.dart';
import '../../../core/localization/app_content_locale.dart';
import '../domain/sermon.dart';
import '../domain/sermon_discovery_facets.dart';
import '../domain/sermon_list_request.dart';
import 'local/sermons_local_data_source.dart';
import 'remote/sermons_remote_data_source.dart';
import 'sermons_repository_contract.dart';

class CachedSermonsRepository implements SermonsRepository {
  const CachedSermonsRepository({
    required this.remoteDataSource,
    required this.localDataSource,
    this.contentLocale = currentAppContentLocale,
  });

  final SermonsRemoteDataSource remoteDataSource;
  final SermonsLocalDataSource localDataSource;

  /// The content locale requests are sent in now. The cache holds one copy
  /// of each sermon, in the locale requests use: an answer to a request sent
  /// in another locale (the device language changed while it was in flight)
  /// is not cached, or a later open would show the old language.
  final String Function() contentLocale;

  @override
  Future<List<Sermon>> getSermons({
    SermonListRequest request = const SermonListRequest(),
  }) async {
    try {
      return await _fetchAndCacheSermons(request);
    } on ApiError {
      final cachedDtos = await localDataSource.fetchSermons(request: request);
      if (cachedDtos.isNotEmpty) {
        return cachedDtos.map((sermon) => sermon.toDomain()).toList();
      }
      rethrow;
    }
  }

  @override
  Stream<List<Sermon>> watchSermons({
    SermonListRequest request = const SermonListRequest(),
  }) async* {
    final cachedDtos = await localDataSource.fetchSermons(request: request);
    final hasCached = cachedDtos.isNotEmpty;
    if (hasCached) {
      yield cachedDtos.map((sermon) => sermon.toDomain()).toList();
    }
    try {
      yield await _fetchAndCacheSermons(request);
    } on ApiError {
      if (!hasCached) {
        rethrow;
      }
    }
  }

  @override
  Future<Sermon?> getSermonById(String sermonId) async {
    try {
      return await _fetchAndCacheSermonById(sermonId);
    } on ApiError catch (error) {
      if (_isAuthoritativeSermonMiss(error)) {
        await localDataSource.deleteSermon(sermonId);
        return null;
      }
      final cachedDto = await localDataSource.fetchSermonById(sermonId);
      if (cachedDto != null) {
        return cachedDto.toDomain();
      }
      rethrow;
    }
  }

  @override
  Stream<Sermon?> watchSermonById(String sermonId) async* {
    final cachedDto = await localDataSource.fetchSermonById(sermonId);
    if (cachedDto != null) {
      yield cachedDto.toDomain();
    }
    try {
      yield await _fetchAndCacheSermonById(sermonId);
    } on ApiError catch (error) {
      if (_isAuthoritativeSermonMiss(error)) {
        await localDataSource.deleteSermon(sermonId);
        yield null;
        return;
      }
      if (cachedDto == null) {
        rethrow;
      }
    }
  }

  @override
  Future<SermonDiscoveryFacets> getDiscoveryFacets() async {
    try {
      return (await remoteDataSource.fetchDiscoveryFacets()).toDomain();
    } on ApiError {
      return (await localDataSource.fetchDiscoveryFacets()).toDomain();
    }
  }

  @override
  Future<List<Sermon>> getRecommendedSermons({
    required String bookId,
    required int chapter,
    String? verseId,
    int limit = 3,
  }) async {
    try {
      final sermonDtos = await remoteDataSource.fetchRecommendedSermons(
        bookId: bookId,
        chapter: chapter,
        verseId: verseId,
        limit: limit,
      );
      return sermonDtos.map((sermon) => sermon.toDomain()).toList();
    } on ApiError {
      final cachedDtos = await localDataSource.fetchRecommendedSermons(
        bookId: bookId,
        chapter: chapter,
        verseId: verseId,
        limit: limit,
      );
      if (cachedDtos.isNotEmpty) {
        return cachedDtos.map((sermon) => sermon.toDomain()).toList();
      }
      rethrow;
    }
  }

  Future<List<Sermon>> _fetchAndCacheSermons(SermonListRequest request) async {
    final sentIn = contentLocale();
    final sermonDtos = await remoteDataSource.fetchSermons(request: request);
    if (request.canRefreshCache && contentLocale() == sentIn) {
      final canReconcileRange =
          request.from != null &&
          request.to != null &&
          sermonDtos.length < request.limit;
      await localDataSource.cacheSermons(
        sermonDtos,
        reconcileFrom: canReconcileRange ? request.from : null,
        reconcileTo: canReconcileRange ? request.to : null,
      );
    }
    return sermonDtos.map((sermon) => sermon.toDomain()).toList();
  }

  Future<Sermon?> _fetchAndCacheSermonById(String sermonId) async {
    final sentIn = contentLocale();
    final sermonDto = await remoteDataSource.fetchSermonById(sermonId);
    if (sermonDto != null) {
      if (contentLocale() == sentIn) {
        await localDataSource.cacheSermons([sermonDto]);
      }
      return sermonDto.toDomain();
    }
    await localDataSource.deleteSermon(sermonId);
    return null;
  }
}

bool _isAuthoritativeSermonMiss(ApiError error) {
  return error.isNotFound || error.hasCode(const {'sermon_not_found'});
}
