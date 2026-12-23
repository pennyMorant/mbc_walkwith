import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/features/sermons/application/player/sermon_player_session.dart';
import 'package:mbc_walkwith/features/sermons/application/player/sermon_sleep_timer.dart';
import 'package:mbc_walkwith/features/sermons/data/local/sermons_local_data_source.dart';
import 'package:mbc_walkwith/features/sermons/data/player/sermon_audio_engine.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_models.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_repository.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _FakeSermonProgressRepository implements SermonProgressRepository {
  double _speed = 1.0;
  String? _recentId;

  @override
  ApiClient get apiClient => throw UnimplementedError();

  @override
  Future<String> Function() get accountKey =>
      () async => 'guest';

  @override
  Future<SermonProgressIdentity> Function() get identity =>
      throw UnimplementedError();

  @override
  SermonsLocalDataSource get localDataSource => throw UnimplementedError();

  @override
  SharedPreferences get sharedPreferences => throw UnimplementedError();

  @override
  bool get useMockRemoteData => true;

  @override
  Future<void> applyRemoteProgress(
    SermonRemoteProgress progress, {
    required String forAccount,
  }) async {}

  @override
  Future<void> clearPosition(String sermonId, {String? forAccount}) async {}

  @override
  Future<SermonRemoteProgress?> fetchRemoteProgress(
    String sermonId, {
    required String forAccount,
  }) async => null;

  @override
  String? recentPlayedSermonId(String accountKey) => _recentId;

  @override
  Future<void> reportProgress({
    required String sermonId,
    required Duration position,
    required bool completed,
    required String forAccount,
  }) async {}

  @override
  Future<void> savePosition({
    required String sermonId,
    required Duration position,
    String? forAccount,
  }) async {}

  @override
  Future<void> saveRecentPlayedSermonId(
    String sermonId, {
    String? forAccount,
  }) async {
    _recentId = sermonId;
  }

  @override
  Future<void> saveSpeed(double speed) async {
    _speed = speed;
  }

  @override
  Future<SermonLocalProgress> savedLocalProgress(
    String sermonId, {
    String? forAccount,
  }) async =>
      const SermonLocalProgress(position: Duration.zero, updatedAt: null);

  @override
  Future<Duration> savedPosition(String sermonId) async => Duration.zero;

  @override
  Future<double> savedProgress({
    required String sermonId,
    required Duration duration,
  }) async => 0;

  @override
  double savedSpeed() => _speed;

  @override
  Stream<Duration> watchSavedPosition(String sermonId) =>
      const Stream<Duration>.empty();
}

class _SleepTestAudioEngine
    implements SermonAudioEngine, SermonVolumeControllable {
  final _positionController = StreamController<Duration>.broadcast();
  final _durationController = StreamController<Duration?>.broadcast();
  final _stateController = StreamController<SermonAudioEngineState>.broadcast();
  final List<double> volumeHistory = <double>[];
  int pauseCount = 0;

  @override
  Stream<Duration> get positionStream => _positionController.stream;

  @override
  Stream<Duration?> get durationStream => _durationController.stream;

  @override
  Stream<SermonAudioEngineState> get stateStream => _stateController.stream;

  @override
  Stream<Object> get errorStream => const Stream<Object>.empty();

  @override
  Future<Duration?> setSource(Sermon sermon, {required double speed}) async {
    return sermon.duration;
  }

  @override
  Future<void> setSpeed(double speed) async {}

  @override
  Future<void> setVolume(double volume) async {
    volumeHistory.add(volume);
  }

  @override
  Future<void> play() async {
    _stateController.add(
      const SermonAudioEngineState(
        isPlaying: true,
        isBuffering: false,
        isCompleted: false,
      ),
    );
  }

  @override
  Future<void> pause() async {
    pauseCount++;
    _stateController.add(
      const SermonAudioEngineState(
        isPlaying: false,
        isBuffering: false,
        isCompleted: false,
      ),
    );
  }

  @override
  Future<void> stop() async {}

  @override
  Future<void> seek(Duration position) async {}

  void emitCompleted() {
    _stateController.add(
      const SermonAudioEngineState(
        isPlaying: false,
        isBuffering: false,
        isCompleted: true,
      ),
    );
  }

  @override
  Future<void> dispose() async {
    await _positionController.close();
    await _durationController.close();
    await _stateController.close();
  }
}

void main() {
  test('sleep timer counts down, fades volume, pauses, and resets', () async {
    final repo = _FakeSermonProgressRepository();
    final engine = _SleepTestAudioEngine();
    final session = SermonPlayerSession(
      repository: () => repo,
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      audioEngineFactory: () => engine,
    );
    addTearDown(session.dispose);

    const sermon = Sermon(
      id: 'sleep-sermon',
      title: 'Evening Meditation',
      speaker: 'Pastor',
      date: '2026-12-20',
      series: 'Psalms',
      summary: 'Summary',
      primaryReference: 'Ps 23:1',
      duration: Duration(minutes: 30),
      outline: [],
      references: [],
      audioUrl: 'http://localhost/audio/sleep.mp3',
    );

    await session.update(sermon: sermon);
    await session.togglePlayback();
    await Future<void>.delayed(Duration.zero);
    expect(session.isPlaying, isTrue);

    session.setSleepTimer(const Duration(seconds: 2));
    expect(session.sleepTimerState.mode, SermonSleepTimerMode.countdown);

    await Future<void>.delayed(const Duration(milliseconds: 2300));

    expect(session.sleepTimerState.mode, SermonSleepTimerMode.off);
    expect(engine.pauseCount, greaterThanOrEqualTo(1));
    expect(engine.volumeHistory.any((v) => v < 1.0), isTrue);
    expect(engine.volumeHistory.last, 1.0);
  });

  test('sleep timer endOfSermon clears when playback completes', () async {
    final repo = _FakeSermonProgressRepository();
    final engine = _SleepTestAudioEngine();
    final session = SermonPlayerSession(
      repository: () => repo,
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      audioEngineFactory: () => engine,
    );
    addTearDown(session.dispose);

    const sermon = Sermon(
      id: 'sleep-end-sermon',
      title: 'Evening Meditation',
      speaker: 'Pastor',
      date: '2026-12-20',
      series: 'Psalms',
      summary: 'Summary',
      primaryReference: 'Ps 23:1',
      duration: Duration(minutes: 10),
      outline: [],
      references: [],
      audioUrl: 'http://localhost/audio/sleep-end.mp3',
    );

    await session.update(sermon: sermon);
    await session.togglePlayback();
    session.setSleepTimerEndOfSermon();
    expect(session.sleepTimerState.mode, SermonSleepTimerMode.endOfSermon);

    engine.emitCompleted();
    await Future<void>.delayed(Duration.zero);
    expect(session.sleepTimerState.mode, SermonSleepTimerMode.off);
  });
}
