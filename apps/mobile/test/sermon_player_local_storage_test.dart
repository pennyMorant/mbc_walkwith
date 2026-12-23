import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/database/app_database.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/features/sermons/application/player/sermon_player_session.dart';
import 'package:mbc_walkwith/features/sermons/data/player/sermon_audio_engine.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_models.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'sermon_player_test_support.dart';
import 'test_database.dart';

void main() {
  late _BrokenStorageRepository repository;
  late LocalAppErrorReporter reporter;
  Object? accountKeyError;

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    final database = AppDatabase(openTestDatabaseConnection());
    accountKeyError = null;
    repository = _BrokenStorageRepository(
      preferences,
      database,
      accountKey: () async {
        final error = accountKeyError;
        if (error != null) {
          throw error;
        }
        return 'guest';
      },
    );
    addTearDown(() => closeWhenIdle(repository, database));
    reporter = LocalAppErrorReporter(logToConsole: false);
  });

  List<String?> reportContexts() =>
      reporter.recentReports.map((report) => report.context).toList();

  test('a position that cannot be saved is reported and playback goes on, '
      'from engine events and from the pause button', () async {
    final engine = FakeSermonAudioEngine();
    final uncaught = <Object>[];

    await runZonedGuarded(() async {
      final session = SermonPlayerSession(
        repository: () => repository,
        errorReporter: reporter,
        audioEngineFactory: () => engine,
      );
      addTearDown(session.dispose);
      await session.update(sermon: playerTestSermon, speed: 1);
      await session.togglePlayback();
      engine.emitPosition(const Duration(minutes: 3));
      await flushAsync();
      repository.failWrites = true;

      // The lock screen pauses: the engine binding saves unawaited.
      engine.emitState(_paused);
      await Future<void>.delayed(const Duration(milliseconds: 20));
      engine.emitState(_playing);
      await flushAsync();
      // The player's pause button.
      await session.togglePlayback();
      await Future<void>.delayed(const Duration(milliseconds: 20));

      expect(session.isPlaying, isFalse);
      expect(session.loadError, isNull);
    }, (error, _) => uncaught.add(error));

    expect(uncaught, isEmpty);
    // Both pauses save; the button's pause also saves through the engine's
    // paused state.
    expect(reportContexts(), hasLength(3));
    expect(reportContexts(), everyElement('saving sermon progress locally'));
  });

  test('a saved position that cannot be read is reported and the sermon '
      'plays from the start', () async {
    repository.failReads = true;
    final session = SermonPlayerSession(
      repository: () => repository,
      errorReporter: reporter,
      audioEngineFactory: FakeSermonAudioEngine.new,
    );
    addTearDown(session.dispose);

    await session.update(sermon: playerTestSermon, speed: 1);

    expect(session.loadError, isNull);
    expect(session.loadedUrl, playerTestSermon.audioUrl);
    expect(session.position, Duration.zero);
    expect(reportContexts(), ['reading sermon progress saved locally']);
  });

  test('audio the engine cannot load shows the retry and is not reported', () {
    return _expectLoadFailure(
      reporter: reporter,
      session: SermonPlayerSession(
        repository: () => repository,
        errorReporter: reporter,
        audioEngineFactory: _UnloadableEngine.new,
      ),
      reported: isEmpty,
    );
  });

  test('a load that fails outside the engine shows the retry and is '
      'reported', () {
    accountKeyError = StateError('account key broke');
    return _expectLoadFailure(
      reporter: reporter,
      session: SermonPlayerSession(
        repository: () => repository,
        errorReporter: reporter,
        audioEngineFactory: FakeSermonAudioEngine.new,
      ),
      reported: ['loading sermon audio'],
    );
  });
}

Future<void> _expectLoadFailure({
  required LocalAppErrorReporter reporter,
  required SermonPlayerSession session,
  required Object reported,
}) async {
  addTearDown(session.dispose);

  await session.update(sermon: playerTestSermon, speed: 1);

  expect(session.loadError, 'unavailable');
  expect(session.isLoadingSource, isFalse);
  expect(
    reporter.recentReports.map((report) => report.context).toList(),
    reported,
  );
}

const _playing = SermonAudioEngineState(
  isPlaying: true,
  isBuffering: false,
  isCompleted: false,
);

const _paused = SermonAudioEngineState(
  isPlaying: false,
  isBuffering: false,
  isCompleted: false,
);

class _UnloadableEngine extends FakeSermonAudioEngine {
  @override
  Future<Duration?> setSource(Sermon sermon, {required double speed}) async {
    throw Exception('(0) Source error');
  }
}

class _BrokenStorageRepository extends RecordingSermonProgressRepository {
  _BrokenStorageRepository(
    super.preferences,
    super.database, {
    super.accountKey,
  });

  bool failWrites = false;
  bool failReads = false;

  @override
  Future<void> savePosition({
    required String sermonId,
    required Duration position,
    String? forAccount,
  }) async {
    if (failWrites) {
      throw StateError('SqliteException(10): disk I/O error');
    }
    return super.savePosition(
      sermonId: sermonId,
      position: position,
      forAccount: forAccount,
    );
  }

  @override
  Future<SermonLocalProgress> savedLocalProgress(
    String sermonId, {
    String? forAccount,
  }) async {
    if (failReads) {
      throw StateError('SqliteException(11): database disk image is malformed');
    }
    return super.savedLocalProgress(sermonId, forAccount: forAccount);
  }
}
