import '../domain/sermon.dart';
import '../domain/sermon_discovery_facets.dart';
import '../domain/sermon_list_request.dart';
import 'remote/sermons_remote_data_source.dart';
import 'sermons_repository_contract.dart';

class RemoteSermonsRepository implements SermonsRepository {
  const RemoteSermonsRepository({required this.remoteDataSource});

  final SermonsRemoteDataSource remoteDataSource;

  @override
  Future<List<Sermon>> getSermons({
    SermonListRequest request = const SermonListRequest(),
  }) async {
    final sermonDtos = await remoteDataSource.fetchSermons(request: request);
    return sermonDtos.map((sermon) => sermon.toDomain()).toList();
  }

  @override
  Stream<List<Sermon>> watchSermons({
    SermonListRequest request = const SermonListRequest(),
  }) async* {
    yield await getSermons(request: request);
  }

  @override
  Future<Sermon?> getSermonById(String sermonId) async {
    final sermonDto = await remoteDataSource.fetchSermonById(sermonId);
    return sermonDto?.toDomain();
  }

  @override
  Stream<Sermon?> watchSermonById(String sermonId) async* {
    yield await getSermonById(sermonId);
  }

  @override
  Future<SermonDiscoveryFacets> getDiscoveryFacets() async {
    return (await remoteDataSource.fetchDiscoveryFacets()).toDomain();
  }

  @override
  Future<List<Sermon>> getRecommendedSermons({
    required String bookId,
    required int chapter,
    String? verseId,
    int limit = 3,
  }) async {
    final sermonDtos = await remoteDataSource.fetchRecommendedSermons(
      bookId: bookId,
      chapter: chapter,
      verseId: verseId,
      limit: limit,
    );
    return sermonDtos.map((sermon) => sermon.toDomain()).toList();
  }
}
