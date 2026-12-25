import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/database/app_database.dart';
import 'package:mbc_walkwith/features/sermons/data/local/sermons_local_data_source.dart';
import 'package:mbc_walkwith/features/sermons/data/player/sermon_audio_engine.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_models.dart';
import 'package:mbc_walkwith/features/sermons/data/sermon_progress_repository.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'test_database.dart';

Future<(RecordingSermonProgressRepository, AppDatabase)>
createPlayerTestRepository({Future<String> Function()? accountKey}) async {
  SharedPreferences.setMockInitialValues({});
  final preferences = await SharedPreferences.getInstance();
  final database = AppDatabase(openTestDatabaseConnection());
  final repository = RecordingSermonProgressRepository(
    preferences,
    database,
    accountKey: accountKey,
  );
  return (repository, database);
}

/// Local progress now lives in Drift, so saves and restores complete on real
/// database I/O rather than within a couple of microtask turns.
Future<void> waitFor(
  bool Function() condition, {
  Duration timeout = const Duration(seconds: 2),
}) async {
  final deadline = DateTime.now().add(timeout);
  while (!condition()) {
    if (DateTime.now().isAfter(deadline)) {
      fail('Timed out waiting for asynchronous playback work.');
    }
    await Future<void>.delayed(const Duration(milliseconds: 5));
  }
}

/// `SermonPlayerSession.dispose` intentionally fires a final unawaited save.
/// Close the test database only after that write has finished.
Future<void> closeWhenIdle(
  RecordingSermonProgressRepository repository,
  AppDatabase database,
) async {
  await repository.idle();
  await database.close();
}

Future<void> flushAsync() async {
  await Future<void>.delayed(Duration.zero);
  await Future<void>.delayed(Duration.zero);
}

/// Emits what just_audio does: `isPlaying` is the last play or pause, so it
/// stays true when the sermon ends and while another source loads, which then
/// plays; a pause does not leave the end, a seek does; and a state that did
/// not change is not emitted again.
class FakeSermonAudioEngine implements SermonAudioEngine {
  final _positionController = StreamController<Duration>.broadcast();
  final _durationController = StreamController<Duration?>.broadcast();
  final _stateController = StreamController<SermonAudioEngineState>.broadcast();
  final _errorController = StreamController<Object>.broadcast();

  Sermon? lastSource;
  double? lastSpeed;
  int playCount = 0;
  int pauseCount = 0;
  int stopCount = 0;
  final seekCalls = <Duration>[];
  SermonAudioEngineState _state = _idleState;

  /// Whether the device plays audio or will once it is loaded.
  bool get isPlaying => _state.isPlaying && !_state.isCompleted;

  @override
  Stream<Duration> get positionStream => _positionController.stream;

  @override
  Stream<Duration?> get durationStream => _durationController.stream;

  @override
  Stream<SermonAudioEngineState> get stateStream => _stateController.stream;

  @override
  Stream<Object> get errorStream => _errorController.stream;

  @override
  Future<Duration?> setSource(Sermon sermon, {required double speed}) async {
    lastSource = sermon;
    lastSpeed = speed;
    _emit(isBuffering: true, isCompleted: false);
    _durationController.add(sermon.duration);
    _emit(isBuffering: false);
    return sermon.duration;
  }

  @override
  Future<void> setSpeed(double speed) async {
    lastSpeed = speed;
  }

  @override
  Future<void> play() async {
    playCount += 1;
    _emit(isPlaying: true);
  }

  @override
  Future<void> pause() async {
    pauseCount += 1;
    _emit(isPlaying: false);
  }

  @override
  Future<void> stop() async {
    stopCount += 1;
    emitState(_idleState);
  }

  @override
  Future<void> seek(Duration position) async {
    seekCalls.add(position);
    _emit(isCompleted: false);
    emitPosition(position);
  }

  void emitPosition(Duration position) {
    _positionController.add(position);
  }

  void emitState(SermonAudioEngineState state) {
    if (state.isPlaying == _state.isPlaying &&
        state.isBuffering == _state.isBuffering &&
        state.isCompleted == _state.isCompleted) {
      return;
    }
    _state = state;
    _stateController.add(state);
  }

  /// The sermon reaches its end.
  void emitCompleted() => _emit(isCompleted: true);

  void _emit({bool? isPlaying, bool? isBuffering, bool? isCompleted}) {
    emitState(
      SermonAudioEngineState(
        isPlaying: isPlaying ?? _state.isPlaying,
        isBuffering: isBuffering ?? _state.isBuffering,
        isCompleted: isCompleted ?? _state.isCompleted,
      ),
    );
  }

  /// A failure of the loaded source while it plays.
  void emitError(Object error) {
    _errorController.add(error);
  }

  @override
  Future<void> dispose() async {
    await _positionController.close();
    await _durationController.close();
    await _stateController.close();
    await _errorController.close();
  }
}

const _idleState = SermonAudioEngineState(
  isPlaying: false,
  isBuffering: false,
  isCompleted: false,
);

class BlockingSermonAudioEngine extends FakeSermonAudioEngine {
  final _sourceCompleters = <Completer<Duration?>>[];
  final sourceIds = <String>[];

  @override
  Future<Duration?> setSource(Sermon sermon, {required double speed}) {
    lastSource = sermon;
    lastSpeed = speed;
    sourceIds.add(sermon.id);
    final completer = Completer<Duration?>();
    _sourceCompleters.add(completer);
    return completer.future;
  }

  void completeLoad(int index, Duration? duration) {
    _durationController.add(duration);
    _sourceCompleters[index].complete(duration);
  }
}

class RecordingSermonProgressRepository extends SermonProgressRepository {
  RecordingSermonProgressRepository(
    SharedPreferences preferences,
    AppDatabase database, {
    Future<String> Function()? accountKey,
  }) : super(
         apiClient: ApiClient(config: _testConfig),
         localDataSource: SermonsLocalDataSource(database: database),
         sharedPreferences: preferences,
         useMockRemoteData: false,
         accountKey: accountKey ?? () async => 'guest',
         identity: _testProgressIdentity,
       );

  final savedPositions = <SavedPosition>[];
  final clearedSermonIds = <String>[];
  final reports = <ProgressReport>[];
  SermonRemoteProgress? remoteProgress;
  int _pendingWrites = 0;

  Future<T> _tracked<T>(Future<T> Function() write) async {
    _pendingWrites += 1;
    try {
      return await write();
    } finally {
      _pendingWrites -= 1;
    }
  }

  /// Waits until no local progress write is in flight, letting already
  /// scheduled callbacks start their writes first.
  Future<void> idle() async {
    var quietTurns = 0;
    while (quietTurns < 3) {
      await Future<void>.delayed(const Duration(milliseconds: 5));
      quietTurns = _pendingWrites == 0 ? quietTurns + 1 : 0;
    }
  }

  Object? fetchError;

  @override
  Future<SermonRemoteProgress?> fetchRemoteProgress(
    String sermonId, {
    required String forAccount,
  }) async {
    final error = fetchError;
    if (error != null) {
      throw error;
    }
    return remoteProgress;
  }

  @override
  Future<void> savePosition({
    required String sermonId,
    required Duration position,
    String? forAccount,
  }) async {
    savedPositions.add(SavedPosition(sermonId, position));
    await _tracked(
      () => super.savePosition(
        sermonId: sermonId,
        position: position,
        forAccount: forAccount,
      ),
    );
  }

  @override
  Future<void> clearPosition(String sermonId, {String? forAccount}) async {
    clearedSermonIds.add(sermonId);
    await _tracked(() => super.clearPosition(sermonId, forAccount: forAccount));
  }

  /// Records every report the player makes, for whichever account.
  @override
  Future<void> reportProgress({
    required String sermonId,
    required Duration position,
    required bool completed,
    required String forAccount,
  }) async {
    reports.add(ProgressReport(sermonId, position, completed));
    final error = reportError;
    if (error != null) {
      throw error;
    }
  }

  Object? reportError;
}

class SavedPosition {
  const SavedPosition(this.sermonId, this.position);

  final String sermonId;
  final Duration position;
}

class ProgressReport {
  const ProgressReport(this.sermonId, this.position, this.completed);

  final String sermonId;
  final Duration position;
  final bool completed;
}

const playerTestSermon = Sermon(
  id: 'native-player-sermon',
  title: 'Native Player Sermon',
  speaker: 'Pastor',
  date: '2026-06-07',
  series: 'Sunday',
  primaryReference: 'John 15:5',
  duration: Duration(minutes: 30),
  summary: 'Sermon summary.',
  outline: [],
  references: [],
  audioUrl: 'https://example.com/native-player-sermon.mp3',
);

const playerTestSecondSermon = Sermon(
  id: 'native-player-sermon-2',
  title: 'Second Native Player Sermon',
  speaker: 'Pastor',
  date: '2026-06-14',
  series: 'Sunday',
  primaryReference: 'John 15:6',
  duration: Duration(minutes: 28),
  summary: 'Second sermon summary.',
  outline: [],
  references: [],
  audioUrl: 'https://example.com/native-player-sermon-2.mp3',
);

const _testConfig = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: true,
);

Future<SermonProgressIdentity> _testProgressIdentity() async {
  return const SermonProgressIdentity(
    accountKey: 'guest',
    externalUserId: 'ext_player_session_test',
  );
}
