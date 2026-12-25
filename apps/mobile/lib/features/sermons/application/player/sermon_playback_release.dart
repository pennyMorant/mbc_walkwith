import 'package:flutter/foundation.dart';

import '../../domain/sermon.dart';
import 'sermon_audio_engine_binding.dart';
import 'sermon_playback_lifecycle.dart';
import 'sermon_playback_progress_coordinator.dart';
import 'sermon_playback_state.dart';

/// Ends the loaded playback before another source or another account takes
/// over: the engine pauses, and the last position is kept with the sermon and
/// the account it belongs to.
class SermonPlaybackRelease {
  const SermonPlaybackRelease({
    required SermonPlaybackState state,
    required SermonAudioEngineBinding engineBinding,
    required SermonPlaybackProgressCoordinator progress,
    required SermonPlaybackScheduler scheduler,
    required VoidCallback restoreVolume,
    required VoidCallback releaseMediaSession,
  }) : _state = state,
       _engineBinding = engineBinding,
       _progress = progress,
       _scheduler = scheduler,
       _restoreVolume = restoreVolume,
       _releaseMediaSession = releaseMediaSession;

  final SermonPlaybackState _state;
  final SermonAudioEngineBinding _engineBinding;
  final SermonPlaybackProgressCoordinator _progress;
  final SermonPlaybackScheduler _scheduler;
  final VoidCallback _restoreVolume;
  final VoidCallback _releaseMediaSession;

  /// Stops [previous] and saves its position before another source, or the
  /// same one again, loads. just_audio plays a source loaded while it is
  /// playing, so the engine is paused first: a sermon plays only when the
  /// listener starts it. The playback loses its owner before that, so the
  /// pause saves nothing more. A sermon replaced by [next] leaves the lock
  /// screen, whose play button would start [next] under the old title.
  Future<void> forSourceSwitch(Sermon? previous, {required Sermon next}) async {
    if (previous?.id != next.id) {
      _releaseMediaSession();
    }
    _scheduler.cancelAll();
    _restoreVolume();

    final previousPosition = _state.position;
    final previousDuration = previous == null
        ? Duration.zero
        : _state.effectiveDuration(previous);
    final accountKey = _state.accountKey;
    final shouldSave =
        previous != null &&
        accountKey != null &&
        previous.hasAudio &&
        // Its end was saved when it was reached.
        !_state.isCompleted &&
        (_state.loadedUrl == previous.audioUrl ||
            previousPosition > Duration.zero);

    _state.accountKey = null;
    _state.isPlaying = false;
    _state.isBuffering = false;
    await _engineBinding.engine?.pause();
    if (!shouldSave) {
      return;
    }
    await _progress.saveForSourceSwitch(
      sermon: previous,
      position: previousPosition,
      duration: previousDuration,
      accountKey: accountKey,
    );
  }

  /// The signed-in account changed while [SermonPlaybackState.sermon] was
  /// loaded or loading. That playback belongs to the account that loaded it:
  /// pause it, keep its position with that account, and unload the source so
  /// the next play restores the new account's own position.
  ///
  /// The playback loses its owner before the engine pauses, so nothing it
  /// still reports (the paused position, a debounced save) is saved after
  /// this, for either account. It leaves the lock screen first, so its
  /// buttons cannot resume the previous account's playback.
  Future<void> forAccountChange() async {
    final sermon = _state.sermon;
    if (sermon == null) {
      return;
    }
    _releaseMediaSession();
    _scheduler.cancelAll();
    final owner = _state.accountKey;
    final position = _state.position;
    final shouldSave =
        owner != null &&
        sermon.hasAudio &&
        !_state.isCompleted &&
        position > Duration.zero;
    _state.accountKey = null;
    _state.isPlaying = false;
    _state.isBuffering = false;
    _state.isLoadingSource = false;
    _state.isCompleted = false;
    _state.loadedUrl = null;
    _state.setPosition(Duration.zero);
    _state.notify();
    await _engineBinding.engine?.pause();
    if (shouldSave) {
      await _progress.saveLocalPosition(
        sermonId: sermon.id,
        position: position,
        accountKey: owner,
      );
    }
  }
}
