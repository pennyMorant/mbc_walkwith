import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/sermons/application/sermon_list_actions.dart';
import 'package:mbc_walkwith/features/sermons/application/sermon_providers.dart';
import 'package:mbc_walkwith/features/sermons/data/sermons_repository.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_discovery_facets.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_list_request.dart';

void main() {
  const request = SermonListRequest(query: 'grace');

  ProviderContainer containerWith(_CountingSermonsRepository repository) {
    final container = ProviderContainer.test(
      overrides: [sermonsRepositoryProvider.overrideWithValue(repository)],
    );
    // Keep the list alive the way the open sermons tab does.
    container.listen(sermonsProvider(request), (_, _) {});
    return container;
  }

  test('refresh fetches the list and reloads it', () async {
    final repository = _CountingSermonsRepository();
    final container = containerWith(repository);
    await container.read(sermonsProvider(request).future);
    expect(repository.watchCalls, 1);

    await container.read(sermonListActionsProvider).refresh(request);
    await container.read(sermonsProvider(request).future);

    expect(repository.fetchCalls, 1);
    expect(repository.watchCalls, 2);
  });

  test(
    'a failed fetch still reloads the cached list and reports the error',
    () async {
      final repository = _CountingSermonsRepository(failFetch: true);
      final container = containerWith(repository);
      await container.read(sermonsProvider(request).future);

      await expectLater(
        container.read(sermonListActionsProvider).refresh(request),
        throwsA(isA<StateError>()),
      );
      await container.read(sermonsProvider(request).future);

      expect(repository.watchCalls, 2);
    },
  );
}

class _CountingSermonsRepository implements SermonsRepository {
  _CountingSermonsRepository({this.failFetch = false});

  final bool failFetch;
  int fetchCalls = 0;
  int watchCalls = 0;

  @override
  Future<List<Sermon>> getSermons({
    SermonListRequest request = const SermonListRequest(),
  }) async {
    fetchCalls += 1;
    if (failFetch) {
      throw StateError('offline');
    }
    return const [];
  }

  @override
  Stream<List<Sermon>> watchSermons({
    SermonListRequest request = const SermonListRequest(),
  }) {
    watchCalls += 1;
    return Stream.value(const []);
  }

  @override
  Future<Sermon?> getSermonById(String sermonId) async => null;

  @override
  Stream<Sermon?> watchSermonById(String sermonId) => Stream.value(null);

  @override
  Future<SermonDiscoveryFacets> getDiscoveryFacets() =>
      throw UnimplementedError();

  @override
  Future<List<Sermon>> getRecommendedSermons({
    required String bookId,
    required int chapter,
    String? verseId,
    int limit = 3,
  }) async => const [];
}
