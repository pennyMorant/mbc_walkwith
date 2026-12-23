import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/features/sermons/application/player/sermon_player_session.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_models.dart';

import 'sermon_player_test_support.dart';

void main() {
  test('loads the next sermon when switching during source loading', () async {
    final (repository, database) = await createPlayerTestRepository();
    addTearDown(() => closeWhenIdle(repository, database));
    final engine = BlockingSermonAudioEngine();
    final session = SermonPlayerSession(
      repository: () => repository,
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      audioEngineFactory: () => engine,
    );
    addTearDown(session.dispose);

    final firstLoad = session.update(sermon: playerTestSermon, speed: 1);
    await flushAsync();

    expect(session.isLoadingSource, isTrue);
    expect(engine.sourceIds, [playerTestSermon.id]);

    final secondLoad = session.update(sermon: playerTestSecondSermon, speed: 1);
    await flushAsync();

    expect(engine.sourceIds, [playerTestSermon.id, playerTestSecondSermon.id]);

    engine.completeLoad(0, playerTestSermon.duration);
    await firstLoad;
    await flushAsync();

    expect(session.loadedUrl, isNull);
    expect(session.isLoadingSource, isTrue);

    engine.completeLoad(1, playerTestSecondSermon.duration);
    await secondLoad;
    await flushAsync();

    expect(session.loadedUrl, playerTestSecondSermon.audioUrl);
    expect(session.duration, playerTestSecondSermon.duration);
    expect(session.isLoadingSource, isFalse);
  });

  test('keeps source-switch progress owned by the previous sermon', () async {
    final (repository, database) = await createPlayerTestRepository();
    addTearDown(() => closeWhenIdle(repository, database));
    final engine = PausingOnSourceChangeAudioEngine();
    final session = SermonPlayerSession(
      repository: () => repository,
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      audioEngineFactory: () => engine,
    );
    addTearDown(session.dispose);

    await session.update(sermon: playerTestSermon, speed: 1);
    await session.togglePlayback();
    engine.emitPosition(const Duration(minutes: 8));
    await flushAsync();

    await session.update(sermon: playerTestSecondSermon, speed: 1);
    await waitFor(
      () => repository.reports.any(
        (report) => report.sermonId == playerTestSermon.id,
      ),
    );

    expect(repository.savedPositions.last.sermonId, playerTestSermon.id);
    expect(repository.savedPositions.last.position, const Duration(minutes: 8));
    expect(repository.reports.last.sermonId, playerTestSermon.id);
    expect(
      repository.reports.where(
        (report) => report.sermonId == playerTestSecondSermon.id,
      ),
      isEmpty,
    );
  });

  test(
    'restores newer server progress asynchronously over stale local progress',
    () async {
      final (repository, database) = await createPlayerTestRepository();
      addTearDown(() => closeWhenIdle(repository, database));
      await repository.savePosition(
        sermonId: playerTestSermon.id,
        position: const Duration(minutes: 2),
      );
      repository.remoteProgress = SermonRemoteProgress(
        sermonId: playerTestSermon.id,
        position: const Duration(minutes: 10),
        completed: false,
        updatedAt: DateTime.now().toUtc().add(const Duration(minutes: 1)),
      );
      final engine = FakeSermonAudioEngine();
      final session = SermonPlayerSession(
        repository: () => repository,
        errorReporter: LocalAppErrorReporter(logToConsole: false),
        audioEngineFactory: () => engine,
      );
      addTearDown(session.dispose);

      await session.update(sermon: playerTestSermon, speed: 1);
      await waitFor(
        () => engine.seekCalls.contains(const Duration(minutes: 10)),
      );

      expect(engine.seekCalls.last, const Duration(minutes: 10));
      expect(
        await repository.savedPosition(playerTestSermon.id),
        const Duration(minutes: 10),
      );
    },
  );

  test(
    'restores local progress immediately even when remote progress API fails',
    () async {
      final (repository, database) = await createPlayerTestRepository();
      addTearDown(() => closeWhenIdle(repository, database));
      await repository.savePosition(
        sermonId: playerTestSermon.id,
        position: const Duration(minutes: 4),
      );
      repository.fetchError = const ApiError(message: 'offline');
      final engine = FakeSermonAudioEngine();
      final session = SermonPlayerSession(
        repository: () => repository,
        errorReporter: LocalAppErrorReporter(logToConsole: false),
        audioEngineFactory: () => engine,
      );
      addTearDown(session.dispose);

      await session.update(sermon: playerTestSermon, speed: 1);
      await waitFor(
        () => engine.seekCalls.contains(const Duration(minutes: 4)),
      );

      expect(engine.seekCalls.last, const Duration(minutes: 4));
      expect(session.loadError, isNull);
      expect(session.loadedUrl, playerTestSermon.audioUrl);
    },
  );
}
