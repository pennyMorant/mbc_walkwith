import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/features/sermons/application/player/sermon_player_session.dart';
import 'package:mbc_walkwith/features/sermons/application/player/sermon_player_session_provider.dart';
import 'package:mbc_walkwith/features/sermons/data/player/sermon_audio_engine.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_repository.dart';

import 'sermon_player_test_support.dart';

void main() {
  test('disposing the player provider saves the last position', () async {
    final (repository, database) = await createPlayerTestRepository();
    final engine = FakeSermonAudioEngine();
    final container = ProviderContainer(
      overrides: [
        sermonProgressRepositoryProvider.overrideWithValue(repository),
        sermonAudioEngineFactoryProvider.overrideWithValue(() => engine),
      ],
    );
    final session = container.read(sermonPlayerSessionProvider);
    await session.update(sermon: playerTestSermon);
    await session.togglePlayback();
    await flushAsync();
    engine.emitPosition(const Duration(minutes: 5));
    await flushAsync();

    container.dispose();
    await waitFor(
      () => repository.savedPositions.any(
        (saved) => saved.position == const Duration(minutes: 5),
      ),
    );
    await closeWhenIdle(repository, database);
  });

  test(
    'reports completion from native playback state and can replay',
    () async {
      final (repository, database) = await createPlayerTestRepository();
      addTearDown(() => closeWhenIdle(repository, database));
      final engine = FakeSermonAudioEngine();
      final session = SermonPlayerSession(
        repository: () => repository,
        errorReporter: LocalAppErrorReporter(logToConsole: false),
        audioEngineFactory: () => engine,
      );
      addTearDown(session.dispose);

      await session.update(sermon: playerTestSermon, speed: 1.25);

      expect(engine.lastSource?.id, playerTestSermon.id);
      expect(engine.lastSpeed, 1.25);
      expect(session.loadedUrl, playerTestSermon.audioUrl);

      await session.togglePlayback();
      await flushAsync();
      expect(session.isPlaying, isTrue);

      engine.emitPosition(const Duration(minutes: 29, seconds: 58));
      engine.emitState(
        const SermonAudioEngineState(
          isPlaying: false,
          isBuffering: false,
          isCompleted: true,
        ),
      );
      await waitFor(() => repository.reports.any((report) => report.completed));

      expect(session.isCompleted, isTrue);
      expect(session.position, playerTestSermon.duration);
      expect(repository.clearedSermonIds, contains(playerTestSermon.id));
      expect(repository.reports.last.completed, isTrue);

      await session.togglePlayback();
      await waitFor(() => engine.playCount == 2);

      expect(engine.seekCalls.last, Duration.zero);
      expect(engine.playCount, 2);
    },
  );

  test('saves progress when native media controls pause playback', () async {
    final (repository, database) = await createPlayerTestRepository();
    addTearDown(() => closeWhenIdle(repository, database));
    final engine = FakeSermonAudioEngine();
    final session = SermonPlayerSession(
      repository: () => repository,
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      audioEngineFactory: () => engine,
    );
    addTearDown(session.dispose);

    await session.update(sermon: playerTestSermon, speed: 1);
    await session.togglePlayback();
    await flushAsync();

    const pausedPosition = Duration(minutes: 7, seconds: 12);
    engine.emitPosition(pausedPosition);
    engine.emitState(
      const SermonAudioEngineState(
        isPlaying: false,
        isBuffering: false,
        isCompleted: false,
      ),
    );
    await waitFor(
      () =>
          repository.reports.any((report) => report.position == pausedPosition),
    );

    expect(repository.savedPositions.last.position, pausedPosition);
    expect(repository.reports.last.position, pausedPosition);
    expect(repository.reports.last.completed, isFalse);
  });

  test('an audio error mid-sermon stops playback, keeps the position and '
      'offers a retry that resumes there', () async {
    final (repository, database) = await createPlayerTestRepository();
    addTearDown(() => closeWhenIdle(repository, database));
    final engine = FakeSermonAudioEngine();
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final session = SermonPlayerSession(
      repository: () => repository,
      errorReporter: reporter,
      audioEngineFactory: () => engine,
    );
    addTearDown(session.dispose);

    await session.update(sermon: playerTestSermon, speed: 1);
    await session.togglePlayback();
    await flushAsync();
    const failedAt = Duration(minutes: 12);
    engine.emitPosition(failedAt);
    await flushAsync();

    // just_audio goes idle and keeps saying it plays; only the error says
    // the stream broke.
    engine.emitError(Exception('(2) Source error'));
    await waitFor(() => repository.reports.any((r) => r.position == failedAt));

    expect(session.isPlaying, isFalse);
    expect(session.loadError, 'unavailable');
    expect(engine.pauseCount, 1);
    expect(repository.savedPositions.last.position, failedAt);
    expect(reporter.recentReports, isEmpty);

    await session.update(
      sermon: playerTestSermon,
      speed: 1,
      reloadSource: true,
    );

    expect(session.loadError, isNull);
    expect(session.loadedUrl, playerTestSermon.audioUrl);
    expect(session.position, failedAt);
  });

  test('records recently played sermon when playback starts', () async {
    final (repository, database) = await createPlayerTestRepository();
    addTearDown(() => closeWhenIdle(repository, database));
    final engine = FakeSermonAudioEngine();
    String? recentSermonId;
    final session = SermonPlayerSession(
      repository: () => repository,
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      audioEngineFactory: () => engine,
      onRecentPlayedChanged: (sermonId) => recentSermonId = sermonId,
    );
    addTearDown(session.dispose);

    await session.update(sermon: playerTestSermon, speed: 1);
    await session.togglePlayback();
    await flushAsync();

    expect(recentSermonId, playerTestSermon.id);
    expect(repository.recentPlayedSermonId('guest'), playerTestSermon.id);
  });

  test('notifies listeners after local playback progress changes', () async {
    final (repository, database) = await createPlayerTestRepository();
    addTearDown(() => closeWhenIdle(repository, database));
    final engine = FakeSermonAudioEngine();
    final changedSermonIds = <String>[];
    final session = SermonPlayerSession(
      repository: () => repository,
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      audioEngineFactory: () => engine,
      onProgressChanged: changedSermonIds.add,
    );
    addTearDown(session.dispose);

    await session.update(sermon: playerTestSermon, speed: 1);
    await session.togglePlayback();
    engine.emitPosition(const Duration(minutes: 6));
    engine.emitState(
      const SermonAudioEngineState(
        isPlaying: false,
        isBuffering: false,
        isCompleted: false,
      ),
    );
    await flushAsync();

    expect(changedSermonIds, contains(playerTestSermon.id));
    expect(
      await repository.savedPosition(playerTestSermon.id),
      const Duration(minutes: 6),
    );
  });

  test('position ticks update positionNotifier without notifying session listeners', () async {
    final (repository, database) = await createPlayerTestRepository();
    addTearDown(() => closeWhenIdle(repository, database));
    final engine = FakeSermonAudioEngine();
    final session = SermonPlayerSession(
      repository: () => repository,
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      audioEngineFactory: () => engine,
    );
    addTearDown(session.dispose);

    await session.update(sermon: playerTestSermon, speed: 1);
    var structuralNotifications = 0;
    var positionNotifications = 0;
    session.addListener(() => structuralNotifications++);
    session.positionNotifier.addListener(() => positionNotifications++);

    engine.emitPosition(const Duration(seconds: 12));
    engine.emitPosition(const Duration(seconds: 13));
    await flushAsync();

    expect(structuralNotifications, 0);
    expect(positionNotifications, 2);
    expect(session.position, const Duration(seconds: 13));
  });
}
