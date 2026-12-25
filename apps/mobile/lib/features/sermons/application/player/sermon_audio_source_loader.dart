import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../data/player/sermon_audio_engine.dart';
import '../../data/sermon_progress_models.dart';
import '../../domain/sermon.dart';
import 'sermon_audio_engine_binding.dart';
import 'sermon_playback_lifecycle.dart';
import 'sermon_playback_progress_coordinator.dart';
import 'sermon_playback_release.dart';
import 'sermon_playback_state.dart';

/// Loads a sermon's audio into the engine and restores where the listener
/// left off: the local position right away, newer server progress in the
/// background. Every load and user seek bumps a version, so a slower earlier
/// load or a late server reply cannot move a newer sermon or position.
class SermonAudioSourceLoader {
  SermonAudioSourceLoader({
    required SermonPlaybackState state,
    required SermonAudioEngineBinding engineBinding,
    required SermonPlaybackProgressCoordinator progress,
    required SermonPlaybackScheduler scheduler,
    required VoidCallback restoreVolume,
    required VoidCallback releaseMediaSession,
    required AppErrorReporter errorReporter,
  }) : _state = state,
       _engineBinding = engineBinding,
       _progress = progress,
       _releaseMediaSession = releaseMediaSession,
       _errorReporter = errorReporter,
       _release = SermonPlaybackRelease(
         state: state,
         engineBinding: engineBinding,
         progress: progress,
         scheduler: scheduler,
         restoreVolume: restoreVolume,
         releaseMediaSession: releaseMediaSession,
       );

  final SermonPlaybackState _state;
  final SermonAudioEngineBinding _engineBinding;
  final SermonPlaybackProgressCoordinator _progress;
  final VoidCallback _releaseMediaSession;
  final AppErrorReporter _errorReporter;
  final SermonPlaybackRelease _release;

  int _loadVersion = 0;
  int _userSeekVersion = 0;
  String? _loadingUrl;

  /// Starts switching to another source and returns that switch's version.
  int beginSourceSwitch() {
    final switchVersion = ++_loadVersion;
    _userSeekVersion++;
    return switchVersion;
  }

  /// Whether no other load or switch has started since [version].
  bool isLatestLoad(int version) => version == _loadVersion;

  /// A user seek wins over server progress that arrives later.
  void markUserSeek() => _userSeekVersion++;

  /// See [SermonPlaybackRelease.forSourceSwitch].
  Future<void> prepareForSourceSwitch(
    Sermon? previous, {
    required Sermon next,
  }) => _release.forSourceSwitch(previous, next: next);

  /// See [SermonPlaybackRelease.forAccountChange]. A load under way ends
  /// without an effect.
  Future<void> releaseForAccountChange() async {
    if (_state.disposed || _state.sermon == null) {
      return;
    }
    beginSourceSwitch();
    _loadingUrl = null;
    await _release.forAccountChange();
  }

  Future<void> syncAudioSource(
    Sermon sermon, {
    bool reloadSource = false,
  }) async {
    final audioUrl = sermon.audioUrl;
    if (audioUrl == null || audioUrl.isEmpty) {
      _loadVersion++;
      _loadingUrl = null;
      _state.accountKey = null;
      _state.loadedUrl = null;
      _state.loadError = null;
      _state.setPosition(Duration.zero);
      _state.duration = sermon.duration;
      _state.isCompleted = false;
      _releaseMediaSession();
      await _engineBinding.engine?.stop();
      _state.notify();
      return;
    }
    if (!reloadSource) {
      if (_state.loadedUrl == audioUrl) {
        return;
      }
      if (_state.isLoadingSource && _loadingUrl == audioUrl) {
        return;
      }
    }

    final engine = _engineBinding.ensureEngine();
    final loadVersion = ++_loadVersion;
    final seekVersionAtLoad = _userSeekVersion;
    _loadingUrl = audioUrl;
    // The source belongs to an account again once that account is known.
    _state.accountKey = null;
    _state.isLoadingSource = true;
    _state.loadError = null;
    _state.setPosition(Duration.zero);
    _state.duration = sermon.duration;
    _state.isCompleted = false;
    _state.notify();

    final Duration? loadedDuration;
    try {
      loadedDuration = await engine.setSource(sermon, speed: _state.speed);
    } catch (_) {
      // The engine fails a load for ordinary reasons: no network, media it
      // cannot play, or a newer load replacing this one. The player shows the
      // sermon as unavailable with a retry, which is the handling for all of
      // them.
      if (_isCurrentLoad(loadVersion, sermon.id, audioUrl)) {
        _failLoad();
      }
      return;
    }
    try {
      if (!_isCurrentLoad(loadVersion, sermon.id, audioUrl)) {
        return;
      }
      // Fails while the session restore fails: the account is unknown, so
      // the sermon shows its retry and nothing is saved for anyone.
      final accountKey = await _progress.currentAccountKey();
      if (!_isCurrentLoad(loadVersion, sermon.id, audioUrl)) {
        return;
      }
      _state.accountKey = accountKey;
      final localRestore = await _progress.restoreLocalPosition(
        sermon: sermon,
        accountKey: accountKey,
        loadedDuration: loadedDuration,
        seek: engine.seek,
      );
      if (!_isCurrentLoad(loadVersion, sermon.id, audioUrl)) {
        return;
      }
      _state.loadedUrl = audioUrl;
      _loadingUrl = null;
      if (localRestore.restoredPosition != null) {
        _state.setPosition(localRestore.restoredPosition!);
      }
      _state.duration = loadedDuration ?? sermon.duration;
      _state.isLoadingSource = false;
      _state.notify();

      unawaited(
        _syncRemotePositionInBackground(
          sermon: sermon,
          accountKey: accountKey,
          audioUrl: audioUrl,
          loadVersion: loadVersion,
          seekVersionAtLoad: seekVersionAtLoad,
          loadedDuration: loadedDuration,
          localProgress: localRestore.localProgress,
          engine: engine,
        ),
      );
    } catch (error, stack) {
      // Not the engine's load: the session restore failed, which its owner
      // reported, or the App broke. A load a newer one replaced shows and
      // reports nothing.
      if (!_isCurrentLoad(loadVersion, sermon.id, audioUrl)) {
        return;
      }
      _errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'loading sermon audio',
      );
      _failLoad();
    }
  }

  void _failLoad() {
    _state.loadedUrl = null;
    _loadingUrl = null;
    _state.loadError = 'unavailable';
    _state.isLoadingSource = false;
    _state.isCompleted = false;
    _state.notify();
  }

  Future<void> _syncRemotePositionInBackground({
    required Sermon sermon,
    required String accountKey,
    required String audioUrl,
    required int loadVersion,
    required int seekVersionAtLoad,
    required Duration? loadedDuration,
    required SermonLocalProgress localProgress,
    required SermonAudioEngine engine,
  }) async {
    final Duration? syncedPosition;
    try {
      syncedPosition = await _progress.syncRemotePosition(
        sermon: sermon,
        accountKey: accountKey,
        loadedDuration: loadedDuration,
        localProgress: localProgress,
        seek: engine.seek,
        ownsPlayback: () => _state.accountKey == accountKey,
        shouldApply: () =>
            _isCurrentLoad(loadVersion, sermon.id, audioUrl) &&
            _userSeekVersion == seekVersionAtLoad &&
            !_state.isPlaying,
      );
    } catch (error, stack) {
      // The engine could not move to the server position; the local one
      // stays. Nobody awaits this, so the failure ends here.
      if (_isCurrentLoad(loadVersion, sermon.id, audioUrl)) {
        _errorReporter.reportUnlessExpected(
          error,
          stack,
          context: 'applying server sermon progress',
        );
      }
      return;
    }
    if (syncedPosition != null &&
        _isCurrentLoad(loadVersion, sermon.id, audioUrl)) {
      _state.setPosition(syncedPosition);
    }
  }

  bool _isCurrentLoad(int version, String sermonId, String audioUrl) =>
      !_state.disposed &&
      version == _loadVersion &&
      _state.sermon?.id == sermonId &&
      _state.sermon?.audioUrl == audioUrl;
}
