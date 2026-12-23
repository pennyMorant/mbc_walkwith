import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../domain/sermon.dart';
import '../sermon_progress_models.dart';
import '../sermon_progress_repository.dart';
import 'sermon_audio_engine.dart';
import 'sermon_playback_lifecycle.dart';
import 'sermon_playback_progress_coordinator.dart';
import 'sermon_sleep_timer.dart';

class SermonPlayerSession extends ChangeNotifier {
  SermonPlayerSession({
    required SermonProgressRepository Function() repository,
    SermonAudioEngine Function()? audioEngineFactory,
    ValueChanged<String>? onRecentPlayedChanged,
    ValueChanged<String>? onProgressChanged,
  }) : _progress = SermonPlaybackProgressCoordinator(
         repository: repository,
         onProgressChanged: onProgressChanged,
       ),
       _audioEngineFactory =
           audioEngineFactory ?? JustAudioSermonAudioEngine.new,
       _onRecentPlayedChanged = onRecentPlayedChanged;

  final SermonPlaybackProgressCoordinator _progress;
  final SermonPlaybackSubscriptions _subscriptions =
      SermonPlaybackSubscriptions();
  final SermonPlaybackScheduler _scheduler = SermonPlaybackScheduler();
  final SermonAudioEngine Function() _audioEngineFactory;
  final ValueChanged<String>? _onRecentPlayedChanged;

  /// Dedicated high-frequency notifier for playback position updates so
  /// structural listeners (such as sermon lists) do not rebuild on every tick.
  final ValueNotifier<Duration> positionNotifier = ValueNotifier<Duration>(
    Duration.zero,
  );

  /// Dedicated notifier for sleep timer countdown updates.
  final ValueNotifier<SermonSleepTimerState> sleepTimerNotifier =
      ValueNotifier<SermonSleepTimerState>(const SermonSleepTimerState.off());

  Timer? _sleepTimer;
  SermonAudioEngine? _engine;
  Sermon? _sermon;
  double _speed = 1;
  bool _speedInitialized = false;
  int _loadVersion = 0;
  int _userSeekVersion = 0;
  bool _disposed = false;
  String? _loadingUrl;

  Duration get position => positionNotifier.value;
  SermonSleepTimerState get sleepTimerState => sleepTimerNotifier.value;
  double get speed {
    _ensureSpeedInitialized();
    return _speed;
  }

  void _ensureSpeedInitialized() {
    if (_speedInitialized) {
      return;
    }
    _speedInitialized = true;
    try {
      _speed = _progress.savedSpeed();
    } catch (_) {
      _speed = 1.0;
    }
  }

  Duration duration = Duration.zero;
  String? loadedUrl;
  String? loadError;
  bool isPlaying = false;
  bool isBuffering = false;
  bool isLoadingSource = false;
  bool isCompleted = false;

  String? get currentSermonId => _sermon?.id;

  Duration effectiveDuration(Sermon sermon) =>
      duration > Duration.zero ? duration : sermon.duration;

  void setSleepTimer(Duration duration, {int? presetMinutes}) {
    _sleepTimer?.cancel();
    _sleepTimer = null;
    _restoreVolumeIfNeeded();
    if (_disposed || duration <= Duration.zero) {
      if (!_disposed) {
        sleepTimerNotifier.value = const SermonSleepTimerState.off();
      }
      return;
    }
    sleepTimerNotifier.value = SermonSleepTimerState.countdown(
      duration,
      presetMinutes: presetMinutes,
    );
    _sleepTimer = Timer.periodic(
      const Duration(seconds: 1),
      (_) => _onSleepTimerTick(),
    );
  }

  void setSleepTimerEndOfSermon() {
    _sleepTimer?.cancel();
    _sleepTimer = null;
    _restoreVolumeIfNeeded();
    if (!_disposed) {
      sleepTimerNotifier.value = const SermonSleepTimerState.endOfSermon();
    }
  }

  void cancelSleepTimer() {
    _sleepTimer?.cancel();
    _sleepTimer = null;
    _restoreVolumeIfNeeded();
    if (!_disposed && sleepTimerNotifier.value.isActive) {
      sleepTimerNotifier.value = const SermonSleepTimerState.off();
    }
  }

  void _onSleepTimerTick() {
    if (_disposed) {
      _sleepTimer?.cancel();
      _sleepTimer = null;
      return;
    }
    final state = sleepTimerNotifier.value;
    if (state.mode != SermonSleepTimerMode.countdown ||
        state.remaining == null) {
      _sleepTimer?.cancel();
      _sleepTimer = null;
      return;
    }
    final next = state.remaining! - const Duration(seconds: 1);
    if (next <= Duration.zero) {
      _sleepTimer?.cancel();
      _sleepTimer = null;
      sleepTimerNotifier.value = const SermonSleepTimerState.off();
      unawaited(_finishSleepTimer());
      return;
    }
    sleepTimerNotifier.value = SermonSleepTimerState.countdown(
      next,
      presetMinutes: state.presetMinutes,
    );
    if (isPlaying && next.inSeconds <= 3) {
      final engine = _engine;
      if (engine case final SermonVolumeControllable controllable) {
        unawaited(controllable.setVolume(next.inSeconds / 4.0));
      }
    }
  }

  Future<void> _finishSleepTimer() async {
    if (_disposed) {
      return;
    }
    if (isPlaying) {
      await _engine?.pause();
      await _saveAndReportProgress();
    }
    _restoreVolumeIfNeeded();
  }

  void _restoreVolumeIfNeeded() {
    final engine = _engine;
    if (engine case final SermonVolumeControllable controllable) {
      unawaited(controllable.setVolume(1.0));
    }
  }

  Future<void> setSpeed(double nextSpeed) async {
    _speedInitialized = true;
    final normalized = SermonProgressThresholds.allowedSpeeds.contains(nextSpeed)
        ? nextSpeed
        : 1.0;
    if (_speed == normalized) {
      return;
    }
    _speed = normalized;
    _notify();
    unawaited(_progress.saveSpeed(normalized));
    await _engine?.setSpeed(normalized);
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
    final targetSpeed = speed ?? _speed;
    final previous = _sermon;
    final sourceChanged =
        previous?.id != sermon.id || previous?.audioUrl != sermon.audioUrl;
    if (sourceChanged || reloadSource) {
      final switchVersion = ++_loadVersion;
      _userSeekVersion++;
      await _prepareForSourceSwitch(previous);
      if (_disposed || switchVersion != _loadVersion) {
        return;
      }
      _sermon = sermon;
      _speed = targetSpeed;
      duration = sermon.duration;
      await _syncAudioSource(sermon, reloadSource: reloadSource);
      return;
    }
    _sermon = sermon;
    duration = duration > Duration.zero ? duration : sermon.duration;
    if (speed != null && speed != _speed) {
      await setSpeed(speed);
    }
  }

  Future<void> togglePlayback() async {
    final sermon = _sermon;
    if (sermon == null) {
      return;
    }
    if (isPlaying) {
      await _engine?.pause();
      await _saveAndReportProgress();
      return;
    }
    if (loadedUrl != sermon.audioUrl) {
      await _syncAudioSource(sermon);
    }
    if (loadError == null) {
      if (isCompleted) {
        await seekToProgress(0);
      }
      final timerState = sleepTimerNotifier.value;
      if (timerState.mode != SermonSleepTimerMode.countdown ||
          (timerState.remaining?.inSeconds ?? 0) > 3) {
        _restoreVolumeIfNeeded();
      }
      await _progress.saveRecentPlayedSermonId(sermon.id);
      _onRecentPlayedChanged?.call(sermon.id);
      _scheduler.startProgressReporting(_saveAndReportProgress);
      await _engine?.play();
    }
  }

  Future<void> seekToProgress(double value) async {
    final sermon = _sermon;
    if (sermon == null) {
      return;
    }
    final currentDuration = effectiveDuration(sermon);
    if (currentDuration.inMilliseconds <= 0) {
      return;
    }
    final nextPosition = Duration(
      milliseconds: (currentDuration.inMilliseconds * value.clamp(0, 1))
          .round(),
    );
    _userSeekVersion++;
    isCompleted = false;
    _setPosition(nextPosition);
    await _engine?.seek(nextPosition);
    await _saveAndReportProgress(positionOverride: nextPosition);
    _notify();
  }

  Future<void> seekRelative(Duration offset) async {
    final sermon = _sermon;
    if (sermon == null) {
      return;
    }
    final currentDuration = effectiveDuration(sermon);
    final next = position + offset;
    final clamped = next < Duration.zero
        ? Duration.zero
        : next > currentDuration
        ? currentDuration
        : next;
    _userSeekVersion++;
    isCompleted = false;
    _setPosition(clamped);
    await _engine?.seek(clamped);
    await _saveAndReportProgress(positionOverride: clamped);
    _notify();
  }

  Future<void> _saveAndReportProgress({Duration? positionOverride}) async {
    final sermon = _sermon;
    if (sermon == null || !sermon.hasAudio) {
      return;
    }
    await _progress.saveAndReport(
      sermon: sermon,
      position: positionOverride ?? position,
      duration: effectiveDuration(sermon),
    );
  }

  Future<void> _prepareForSourceSwitch(Sermon? previous) async {
    _scheduler.cancelAll();
    _restoreVolumeIfNeeded();

    final previousPosition = position;
    final previousDuration = previous == null
        ? Duration.zero
        : effectiveDuration(previous);
    final shouldSave =
        previous != null &&
        previous.hasAudio &&
        (loadedUrl == previous.audioUrl || previousPosition > Duration.zero);

    isPlaying = false;
    isBuffering = false;
    if (!shouldSave) {
      return;
    }
    await _progress.saveForSourceSwitch(
      sermon: previous,
      position: previousPosition,
      duration: previousDuration,
    );
  }

  @override
  void dispose() {
    _disposed = true;
    _sleepTimer?.cancel();
    _sleepTimer = null;
    _scheduler.cancelAll();
    unawaited(_saveAndReportProgress());
    _subscriptions.cancel();
    positionNotifier.dispose();
    sleepTimerNotifier.dispose();
    final engine = _engine;
    if (engine != null) unawaited(engine.dispose());
    super.dispose();
  }

  SermonAudioEngine _ensureEngine() {
    final existing = _engine;
    if (existing != null) {
      return existing;
    }

    final engine = _audioEngineFactory();
    _engine = engine;
    _subscriptions.bind(
      engine: engine,
      onPosition: (nextPosition) {
        _setPosition(nextPosition);
        _schedulePositionSave(nextPosition);
      },
      onDuration: (nextDuration) {
        if (nextDuration == null || nextDuration == duration) {
          return;
        }
        duration = nextDuration;
        _notify();
      },
      onState: _handleEngineState,
    );
    return engine;
  }

  Future<void> _syncAudioSource(
    Sermon sermon, {
    bool reloadSource = false,
  }) async {
    final audioUrl = sermon.audioUrl;
    if (audioUrl == null || audioUrl.isEmpty) {
      _loadVersion++;
      _loadingUrl = null;
      loadedUrl = null;
      loadError = null;
      _setPosition(Duration.zero);
      duration = sermon.duration;
      isCompleted = false;
      await _engine?.stop();
      _notify();
      return;
    }
    if (!reloadSource) {
      if (loadedUrl == audioUrl) {
        return;
      }
      if (isLoadingSource && _loadingUrl == audioUrl) {
        return;
      }
    }

    final engine = _ensureEngine();
    final loadVersion = ++_loadVersion;
    final seekVersionAtLoad = _userSeekVersion;
    _loadingUrl = audioUrl;
    isLoadingSource = true;
    loadError = null;
    _setPosition(Duration.zero);
    duration = sermon.duration;
    isCompleted = false;
    _notify();

    try {
      final loadedDuration = await engine.setSource(sermon, speed: _speed);
      if (!_isCurrentLoad(loadVersion, sermon.id, audioUrl)) {
        return;
      }
      final localRestore = await _progress.restoreLocalPosition(
        sermon: sermon,
        loadedDuration: loadedDuration,
        seek: engine.seek,
      );
      if (!_isCurrentLoad(loadVersion, sermon.id, audioUrl)) {
        return;
      }
      loadedUrl = audioUrl;
      _loadingUrl = null;
      if (localRestore.restoredPosition != null) {
        _setPosition(localRestore.restoredPosition!);
      }
      duration = loadedDuration ?? sermon.duration;
      isLoadingSource = false;
      _notify();

      unawaited(
        _syncRemotePositionInBackground(
          sermon: sermon,
          audioUrl: audioUrl,
          loadVersion: loadVersion,
          seekVersionAtLoad: seekVersionAtLoad,
          loadedDuration: loadedDuration,
          localProgress: localRestore.localProgress,
          engine: engine,
        ),
      );
    } catch (_) {
      if (!_isCurrentLoad(loadVersion, sermon.id, audioUrl)) {
        return;
      }
      loadedUrl = null;
      _loadingUrl = null;
      loadError = 'unavailable';
      isLoadingSource = false;
      isCompleted = false;
      _notify();
    }
  }

  Future<void> _syncRemotePositionInBackground({
    required Sermon sermon,
    required String audioUrl,
    required int loadVersion,
    required int seekVersionAtLoad,
    required Duration? loadedDuration,
    required SermonLocalProgress localProgress,
    required SermonAudioEngine engine,
  }) async {
    final syncedPosition = await _progress.syncRemotePosition(
      sermon: sermon,
      loadedDuration: loadedDuration,
      localProgress: localProgress,
      seek: engine.seek,
      shouldApply: () =>
          _isCurrentLoad(loadVersion, sermon.id, audioUrl) &&
          _userSeekVersion == seekVersionAtLoad &&
          !isPlaying,
    );
    if (syncedPosition != null &&
        _isCurrentLoad(loadVersion, sermon.id, audioUrl)) {
      _setPosition(syncedPosition);
    }
  }

  void _schedulePositionSave(Duration nextPosition) {
    final sermon = _sermon;
    if (sermon == null || !sermon.hasAudio || isCompleted) {
      return;
    }
    _scheduler.schedulePositionSave(
      () => _progress.saveLocalPosition(
        sermonId: sermon.id,
        position: nextPosition,
      ),
    );
  }

  void _handleEngineState(SermonAudioEngineState nextState) {
    final wasPlaying = isPlaying;
    final becameCompleted = nextState.isCompleted && !isCompleted;
    final changed =
        isPlaying != nextState.isPlaying ||
        isBuffering != nextState.isBuffering ||
        isCompleted != nextState.isCompleted;
    isPlaying = nextState.isPlaying;
    isBuffering = nextState.isBuffering;
    isCompleted = nextState.isCompleted;

    if (isPlaying) {
      _scheduler.startProgressReporting(_saveAndReportProgress);
    } else {
      _scheduler.stopProgressReporting();
    }

    if (becameCompleted) {
      _scheduler.cancelPositionSave();
      if (sleepTimerNotifier.value.mode == SermonSleepTimerMode.endOfSermon) {
        cancelSleepTimer();
      }
      final sermon = _sermon;
      if (sermon != null) {
        final completedPosition = effectiveDuration(sermon);
        if (completedPosition > Duration.zero) {
          _setPosition(completedPosition);
        }
        unawaited(_saveAndReportProgress(positionOverride: position));
      }
    } else if (wasPlaying && !isPlaying) {
      unawaited(_saveAndReportProgress());
    }

    if (changed) {
      _notify();
    }
  }

  bool _isCurrentLoad(int version, String sermonId, String audioUrl) =>
      !_disposed &&
      version == _loadVersion &&
      _sermon?.id == sermonId &&
      _sermon?.audioUrl == audioUrl;

  void _setPosition(Duration nextPosition) {
    if (!_disposed && positionNotifier.value != nextPosition) {
      positionNotifier.value = nextPosition;
    }
  }

  void _notify() {
    if (!_disposed) {
      notifyListeners();
    }
  }
}
