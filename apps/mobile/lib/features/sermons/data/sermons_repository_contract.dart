import '../domain/sermon.dart';
import '../domain/sermon_discovery_facets.dart';
import '../domain/sermon_list_request.dart';

abstract class SermonsRepository {
  Future<List<Sermon>> getSermons({
    SermonListRequest request = const SermonListRequest(),
  });

  Stream<List<Sermon>> watchSermons({
    SermonListRequest request = const SermonListRequest(),
  }) async* {
    yield await getSermons(request: request);
  }

  Future<Sermon?> getSermonById(String sermonId);

  Stream<Sermon?> watchSermonById(String sermonId) async* {
    yield await getSermonById(sermonId);
  }

  Future<SermonDiscoveryFacets> getDiscoveryFacets();

  Future<List<Sermon>> getRecommendedSermons({
    required String bookId,
    required int chapter,
    String? verseId,
    int limit = 3,
  });
}
