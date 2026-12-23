import 'sermon_audio_engine_binding.dart';
import 'sermon_audio_source_loader.dart';
import 'sermon_playback_state.dart';

/// Moves the loaded sermon to the position the listener chose. A user seek
/// wins over server progress that arrives later, and the new position is
/// saved and reported for the account that owns the playback.
class SermonPlaybackSeeker {
  SermonPlaybackSeeker({
    required SermonPlaybackState state,
    required SermonAudioEngineBinding engineBinding,
    required SermonAudioSourceLoader source,
    required Future<void> Function({Duration? positionOverride})
    saveAndReportProgress,
  }) : _state = state,
       _engineBinding = engineBinding,
       _source = source,
       _saveAndReportProgress = saveAndReportProgress;

  final SermonPlaybackState _state;
  final SermonAudioEngineBinding _engineBinding;
  final SermonAudioSourceLoader _source;
  final Future<void> Function({Duration? positionOverride})
  _saveAndReportProgress;

  /// Seeks to [value] of the sermon's length, from 0 to 1.
  Future<void> seekToProgress(double value) async {
    final sermon = _state.sermon;
    if (sermon == null) {
      return;
    }
    final currentDuration = _state.effectiveDuration(sermon);
    if (currentDuration.inMilliseconds <= 0) {
      return;
    }
    final nextPosition = Duration(
      milliseconds: (currentDuration.inMilliseconds * value.clamp(0, 1))
          .round(),
    );
    await _seekTo(nextPosition);
  }

  /// Seeks [offset] from the current position, within the sermon.
  Future<void> seekRelative(Duration offset) async {
    final sermon = _state.sermon;
    if (sermon == null) {
      return;
    }
    final currentDuration = _state.effectiveDuration(sermon);
    final next = _state.position + offset;
    final clamped = next < Duration.zero
        ? Duration.zero
        : next > currentDuration
        ? currentDuration
        : next;
    await _seekTo(clamped);
  }

  /// Seeks to [position], within the sermon: the lock screen's scrubber.
  Future<void> seekTo(Duration position) async {
    final sermon = _state.sermon;
    if (sermon == null) {
      return;
    }
    final currentDuration = _state.effectiveDuration(sermon);
    await _seekTo(
      position < Duration.zero
          ? Duration.zero
          : currentDuration > Duration.zero && position > currentDuration
          ? currentDuration
          : position,
    );
  }

  Future<void> _seekTo(Duration position) async {
    _source.markUserSeek();
    _state.isCompleted = false;
    _state.setPosition(position);
    await _engineBinding.engine?.seek(position);
    await _saveAndReportProgress(positionOverride: position);
    _state.notify();
  }
}
