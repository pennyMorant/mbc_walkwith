import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../../../core/media/app_media_session.dart';
import '../../data/player/sermon_audio_engine.dart';
import '../../data/sermon_progress_models.dart';
import '../../data/sermon_progress_repository.dart';
import '../../domain/sermon.dart';
import 'sermon_audio_engine_binding.dart';
import 'sermon_audio_source_loader.dart';
import 'sermon_media_bridge.dart';
import 'sermon_playback_lifecycle.dart';
import 'sermon_playback_progress_coordinator.dart';
import 'sermon_playback_seeker.dart';
import 'sermon_playback_state.dart';
import 'sermon_sleep_timer.dart';

class SermonPlayerSession extends ChangeNotifier {
  SermonPlayerSession({
    required SermonProgressRepository Function() repository,
    required AppErrorReporter errorReporter,
    SermonAudioEngine Function()? audioEngineFactory,
    AppMediaSession? mediaSession,
    ValueChanged<String>? onRecentPlayedChanged,
    ValueChanged<String>? onProgressChanged,
  }) : _progress = SermonPlaybackProgressCoordinator(
         repository: repository,
         errorReporter: errorReporter,
         onProgressChanged: onProgressChanged,
       ),
       _onRecentPlayedChanged = onRecentPlayedChanged {
    _state = SermonPlaybackState(onChanged: _handleStateChanged);
    _media = SermonMediaBridge(
      mediaSession: mediaSession,
      isPlaying: () => isPlaying,
      onTogglePlayback: togglePlayback,
      onPause: pause,
      onSeek: (position) => _seeker.seekTo(position),
      onSeekRelative: seekRelative,
    );
    _engineBinding = SermonAudioEngineBinding(
      state: _state,
      audioEngineFactory: audioEngineFactory ?? JustAudioSermonAudioEngine.new,
      progress: _progress,
      scheduler: _scheduler,
      saveAndReportProgress: _saveAndReportProgress,
      onCompleted: () {
        if (sleepTimerNotifier.value.mode == SermonSleepTimerMode.endOfSermon) {
          cancelSleepTimer();
        }
      },
    );
    _source = SermonAudioSourceLoader(
      state: _state,
      engineBinding: _engineBinding,
      progress: _progress,
      scheduler: _scheduler,
      restoreVolume: _restoreVolumeIfNeeded,
      releaseMediaSession: _media.release,
      errorReporter: errorReporter,
    );
    _seeker = SermonPlaybackSeeker(
      state: _state,
      engineBinding: _engineBinding,
      source: _source,
      saveAndReportProgress: _saveAndReportProgress,
    );
    _sleepTimer = SermonSleepTimer(
      isPlaying: () => isPlaying,
      setVolume: _setVolume,
      onExpired: _finishSleepTimer,
    );
  }

  final SermonPlaybackProgressCoordinator _progress;
  final SermonPlaybackScheduler _scheduler = SermonPlaybackScheduler();
  final ValueChanged<String>? _onRecentPlayedChanged;
  late final SermonPlaybackState _state;
  late final SermonAudioEngineBinding _engineBinding;
  late final SermonAudioSourceLoader _source;
  late final SermonPlaybackSeeker _seeker;
  late final SermonMediaBridge _media;

  /// Dedicated high-frequency notifier for playback position updates so
  /// structural listeners (such as sermon lists) do not rebuild on every tick.
  ValueNotifier<Duration> get positionNotifier => _state.positionNotifier;

  late final SermonSleepTimer _sleepTimer;

  /// Dedicated notifier for sleep timer countdown updates.
  ValueNotifier<SermonSleepTimerState> get sleepTimerNotifier =>
      _sleepTimer.state;

  bool _speedInitialized = false;

  Duration get position => _state.position;
  SermonSleepTimerState get sleepTimerState => sleepTimerNotifier.value;
  double get speed {
    _ensureSpeedInitialized();
    return _state.speed;
  }

  void _ensureSpeedInitialized() {
    if (_speedInitialized) {
      return;
    }
    _speedInitialized = true;
    _state.speed = _progress.savedSpeed();
  }

  // Kept in [SermonPlaybackState] so the engine binding and source loader
  // can update them; listeners only read them.
  Duration get duration => _state.duration;
  set duration(Duration value) => _state.duration = value;
  String? get loadedUrl => _state.loadedUrl;
  String? get loadError => _state.loadError;
  bool get isPlaying => _state.isPlaying;
  bool get isBuffering => _state.isBuffering;
  bool get isLoadingSource => _state.isLoadingSource;
  bool get isCompleted => _state.isCompleted;

  String? get currentSermonId => _state.sermon?.id;

  Duration effectiveDuration(Sermon sermon) => _state.effectiveDuration(sermon);

  void setSleepTimer(Duration duration, {int? presetMinutes}) {
    _restoreVolumeIfNeeded();
    _sleepTimer.start(duration, presetMinutes: presetMinutes);
  }

  void setSleepTimerEndOfSermon() {
    _restoreVolumeIfNeeded();
    _sleepTimer.untilEndOfSermon();
  }

  void cancelSleepTimer() {
    _restoreVolumeIfNeeded();
    _sleepTimer.cancel();
  }

  Future<void> _finishSleepTimer() async {
    if (_state.disposed) {
      return;
    }
    if (isPlaying) {
      await _engineBinding.engine?.pause();
      await _saveAndReportProgress();
    }
    _restoreVolumeIfNeeded();
  }

  void _restoreVolumeIfNeeded() => _setVolume(1);

  void _setVolume(double volume) {
    final engine = _engineBinding.engine;
    if (engine case final SermonVolumeControllable controllable) {
      unawaited(controllable.setVolume(volume));
    }
  }

  Future<void> setSpeed(double nextSpeed) async {
    _speedInitialized = true;
    final normalized =
        SermonProgressThresholds.allowedSpeeds.contains(nextSpeed)
        ? nextSpeed
        : 1.0;
    if (_state.speed == normalized) {
      return;
    }
    _state.speed = normalized;
    _state.notify();
    unawaited(_progress.saveSpeed(normalized));
    await _engineBinding.engine?.setSpeed(normalized);
  }

  Future<void> update({
    required Sermon sermon,
    double? speed,
    bool reloadSource = false,
  }) async {
    if (speed == null) {
      _ensureSpeedInitialized();
    } else {
      _speedInitialized = true;
    }
    final targetSpeed = speed ?? _state.speed;
    final previous = _state.sermon;
    final sourceChanged =
        previous?.id != sermon.id || previous?.audioUrl != sermon.audioUrl;
    if (sourceChanged || reloadSource) {
      final switchVersion = _source.beginSourceSwitch();
      await _source.prepareForSourceSwitch(previous);
      if (_state.disposed || !_source.isLatestLoad(switchVersion)) {
        return;
      }
      _state.sermon = sermon;
      _state.speed = targetSpeed;
      duration = sermon.duration;
      await _source.syncAudioSource(sermon, reloadSource: reloadSource);
      return;
    }
    _state.sermon = sermon;
    duration = duration > Duration.zero ? duration : sermon.duration;
    if (speed != null && speed != _state.speed) {
      await setSpeed(speed);
    }
  }

  Future<void> togglePlayback() async {
    final sermon = _state.sermon;
    if (sermon == null) {
      return;
    }
    if (isPlaying) {
      await pause();
      return;
    }
    if (loadedUrl != sermon.audioUrl) {
      await _source.syncAudioSource(sermon);
    }
    final accountKey = _state.accountKey;
    if (loadError == null && accountKey != null) {
      if (isCompleted) {
        await seekToProgress(0);
      }
      if (_sleepTimer.allowsFullVolume) {
        _restoreVolumeIfNeeded();
      }
      await _progress.saveRecentPlayedSermonId(
        sermon.id,
        accountKey: accountKey,
      );
      _onRecentPlayedChanged?.call(sermon.id);
      final shown = await _media.activate(
        sermon,
        stillWanted: () => _state.accountKey == accountKey,
      );
      if (!shown) {
        return;
      }
      _scheduler.startProgressReporting(_saveAndReportProgress);
      await _engineBinding.engine?.play();
    }
  }

  Future<void> pause() async {
    if (!isPlaying) {
      return;
    }
    await _engineBinding.engine?.pause();
    await _saveAndReportProgress();
  }

  void _handleStateChanged() {
    _media.sync(_state);
    notifyListeners();
  }

  Future<void> seekToProgress(double value) => _seeker.seekToProgress(value);

  Future<void> seekRelative(Duration offset) => _seeker.seekRelative(offset);

  /// See [SermonAudioSourceLoader.releaseForAccountChange].
  Future<void> releaseForAccountChange() => _source.releaseForAccountChange();

  /// Saves and reports for the account that owns the playback; a playback
  /// without one (released, or not loaded) saves nothing.
  Future<void> _saveAndReportProgress({Duration? positionOverride}) async {
    final sermon = _state.sermon;
    final accountKey = _state.accountKey;
    if (sermon == null || accountKey == null || !sermon.hasAudio) {
      return;
    }
    await _progress.saveAndReport(
      sermon: sermon,
      position: positionOverride ?? position,
      duration: effectiveDuration(sermon),
      accountKey: accountKey,
    );
  }

  @override
  void dispose() {
    _state.disposed = true;
    _scheduler.cancelAll();
    unawaited(_saveAndReportProgress());
    _engineBinding.cancelSubscriptions();
    _sleepTimer.dispose();
    _media.release();
    positionNotifier.dispose();
    final engine = _engineBinding.engine;
    if (engine != null) unawaited(engine.dispose());
    super.dispose();
  }
}
