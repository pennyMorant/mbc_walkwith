import 'dart:async';

import 'package:flutter/foundation.dart';

import '../../data/player/sermon_audio_engine.dart';
import 'sermon_playback_lifecycle.dart';
import 'sermon_playback_progress_coordinator.dart';
import 'sermon_playback_state.dart';

/// Creates the audio engine on first use and keeps the playback state in step
/// with its position, duration, and play, buffering and completion events.
class SermonAudioEngineBinding {
  SermonAudioEngineBinding({
    required SermonPlaybackState state,
    required SermonAudioEngine Function() audioEngineFactory,
    required SermonPlaybackProgressCoordinator progress,
    required SermonPlaybackScheduler scheduler,
    required Future<void> Function({Duration? positionOverride})
    saveAndReportProgress,
    required VoidCallback onCompleted,
  }) : _state = state,
       _audioEngineFactory = audioEngineFactory,
       _progress = progress,
       _scheduler = scheduler,
       _saveAndReportProgress = saveAndReportProgress,
       _onCompleted = onCompleted;

  final SermonPlaybackState _state;
  final SermonAudioEngine Function() _audioEngineFactory;
  final SermonPlaybackProgressCoordinator _progress;
  final SermonPlaybackScheduler _scheduler;
  final Future<void> Function({Duration? positionOverride})
  _saveAndReportProgress;

  /// Runs when playback reaches the end, before the final position is saved.
  final VoidCallback _onCompleted;
  final SermonPlaybackSubscriptions _subscriptions =
      SermonPlaybackSubscriptions();

  SermonAudioEngine? _engine;

  /// The engine, or null until the first audio source is loaded.
  SermonAudioEngine? get engine => _engine;

  SermonAudioEngine ensureEngine() {
    final existing = _engine;
    if (existing != null) {
      return existing;
    }

    final engine = _audioEngineFactory();
    _engine = engine;
    _subscriptions.bind(
      engine: engine,
      onPosition: (nextPosition) {
        // Without an owner the audio is released or not loaded yet: its
        // positions, such as the one just_audio reports for the pause that
        // releases it, are neither shown nor saved.
        if (_state.accountKey == null) {
          return;
        }
        _state.setPosition(nextPosition);
        _schedulePositionSave(nextPosition);
      },
      onDuration: (nextDuration) {
        if (nextDuration == null || nextDuration == _state.duration) {
          return;
        }
        _state.duration = nextDuration;
        _state.notify();
      },
      onState: _handleEngineState,
    );
    return engine;
  }

  void cancelSubscriptions() => _subscriptions.cancel();

  void _schedulePositionSave(Duration nextPosition) {
    final sermon = _state.sermon;
    final accountKey = _state.accountKey;
    if (sermon == null ||
        accountKey == null ||
        !sermon.hasAudio ||
        _state.isCompleted) {
      return;
    }
    _scheduler.schedulePositionSave(
      () => _progress.saveLocalPosition(
        sermonId: sermon.id,
        position: nextPosition,
        accountKey: accountKey,
      ),
    );
  }

  void _handleEngineState(SermonAudioEngineState nextState) {
    final wasPlaying = _state.isPlaying;
    final becameCompleted = nextState.isCompleted && !_state.isCompleted;
    final changed =
        _state.isPlaying != nextState.isPlaying ||
        _state.isBuffering != nextState.isBuffering ||
        _state.isCompleted != nextState.isCompleted;
    _state.isPlaying = nextState.isPlaying;
    _state.isBuffering = nextState.isBuffering;
    _state.isCompleted = nextState.isCompleted;

    if (_state.isPlaying) {
      _scheduler.startProgressReporting(_saveAndReportProgress);
    } else {
      _scheduler.stopProgressReporting();
    }

    if (becameCompleted) {
      _scheduler.cancelPositionSave();
      _onCompleted();
      final sermon = _state.sermon;
      if (sermon != null) {
        final completedPosition = _state.effectiveDuration(sermon);
        if (completedPosition > Duration.zero) {
          _state.setPosition(completedPosition);
        }
        unawaited(_saveAndReportProgress(positionOverride: _state.position));
      }
    } else if (wasPlaying && !_state.isPlaying) {
      unawaited(_saveAndReportProgress());
    }

    if (changed) {
      _state.notify();
    }
  }
}
