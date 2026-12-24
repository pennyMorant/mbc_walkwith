import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/sermons/application/player/sermon_player_session_provider.dart';
import 'package:mbc_walkwith/features/sermons/application/player/sermon_player_snapshot.dart';
import 'package:mbc_walkwith/features/sermons/application/sermon_list_actions.dart';
import 'package:mbc_walkwith/features/sermons/application/sermon_providers.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_repository.dart';
import 'package:mbc_walkwith/features/sermons/data/sermons_repository.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_discovery_facets.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_focus.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_list_request.dart';

import 'member_session_test_support.dart';
import 'sermon_player_test_support.dart';
import 'sermons_tab_test_support.dart';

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

  _playbackTests();
  _snapshotTests();
}

void _playbackTests() {
  ProviderContainer playerContainer(
    FakeSermonAudioEngine engine,
    MemoryProgressRepository progress,
  ) {
    final container = ProviderContainer.test(
      overrides: [
        memberSessionOverride(null),
        sermonProgressRepositoryProvider.overrideWithValue(progress),
        sermonAudioEngineFactoryProvider.overrideWithValue(() => engine),
      ],
    );
    return container;
  }

  test(
    'playing from the list goes through the player session: it restores '
    'the saved position, records the sermon and pauses on a second tap',
    () async {
      final engine = FakeSermonAudioEngine();
      final progress = MemoryProgressRepository(
        positions: {playerTestSermon.id: const Duration(minutes: 10)},
      );
      final container = playerContainer(engine, progress);
      final actions = container.read(sermonListActionsProvider);
      final session = container.read(sermonPlayerSessionProvider);

      await actions.togglePlayback(playerTestSermon);
      await flushAsync();

      expect(engine.lastSource, playerTestSermon);
      expect(engine.seekCalls, contains(const Duration(minutes: 10)));
      expect(engine.playCount, 1);
      expect(session.isPlaying, isTrue);
      expect(progress.recentPlayed, playerTestSermon.id);

      await actions.togglePlayback(playerTestSermon);
      await flushAsync();

      expect(engine.pauseCount, 1);
      expect(session.isPlaying, isFalse);
      expect(engine.playCount, 1);
    },
  );

  test('audio that cannot load is not played; the retry loads it again and '
      'plays it', () async {
    final engine = _FailingLoadEngine()..failures = 1;
    final progress = MemoryProgressRepository();
    final container = playerContainer(engine, progress);
    final actions = container.read(sermonListActionsProvider);
    final session = container.read(sermonPlayerSessionProvider);

    await actions.togglePlayback(playerTestSermon);
    await flushAsync();

    expect(engine.loads, 1);
    expect(engine.playCount, 0);
    expect(session.loadError, isNotNull);

    await actions.retryPlayback(playerTestSermon);
    await flushAsync();

    expect(engine.loads, 2);
    expect(session.loadError, isNull);
    expect(engine.playCount, 1);
    expect(session.isPlaying, isTrue);
  });
}

void _snapshotTests() {
  test('a sermon the player only loaded is not paused until the member '
      'played it', () async {
    final engine = FakeSermonAudioEngine();
    final progress = MemoryProgressRepository(
      positions: {playerTestSermon.id: const Duration(minutes: 10)},
    );
    final container = ProviderContainer.test(
      overrides: [
        memberSessionOverride(null),
        sermonProgressRepositoryProvider.overrideWithValue(progress),
        sermonAudioEngineFactoryProvider.overrideWithValue(() => engine),
      ],
    );
    final session = container.read(sermonPlayerSessionProvider);

    // Opening the detail page loads the sermon at its saved position.
    await session.update(sermon: playerTestSermon);
    await flushAsync();
    expect(session.position, const Duration(minutes: 10));

    final opened = session.snapshot(recentPlayedSermonId: 'another-sermon');
    expect(opened.holds(playerTestSermon), isTrue);
    expect(opened.isPaused, isFalse);
    expect(opened.statusOf(playerTestSermon), SermonPlaybackStatus.none);

    final played = session.snapshot(recentPlayedSermonId: playerTestSermon.id);
    expect(played.isPaused, isTrue);
    expect(played.statusOf(playerTestSermon), SermonPlaybackStatus.paused);
  });
}

class _FailingLoadEngine extends FakeSermonAudioEngine {
  int failures = 0;
  int loads = 0;

  @override
  Future<Duration?> setSource(Sermon sermon, {required double speed}) {
    loads += 1;
    if (failures > 0) {
      failures -= 1;
      throw StateError('no network');
    }
    return super.setSource(sermon, speed: speed);
  }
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
