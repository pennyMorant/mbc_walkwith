import 'package:flutter/foundation.dart';

import '../../domain/sermon.dart';

/// What a `SermonPlayerSession` shows its listeners about the current sermon,
/// shared with the helpers that load audio and follow the audio engine.
class SermonPlaybackState {
  SermonPlaybackState({required VoidCallback onChanged})
    : _onChanged = onChanged;

  final VoidCallback _onChanged;

  /// Dedicated high-frequency notifier for playback position updates so
  /// structural listeners (such as sermon lists) do not rebuild on every tick.
  final ValueNotifier<Duration> positionNotifier = ValueNotifier<Duration>(
    Duration.zero,
  );

  Sermon? sermon;
  double speed = 1;
  bool disposed = false;

  Duration duration = Duration.zero;
  String? loadedUrl;
  String? loadError;
  bool isPlaying = false;
  bool isBuffering = false;
  bool isLoadingSource = false;
  bool isCompleted = false;

  Duration get position => positionNotifier.value;

  Duration effectiveDuration(Sermon sermon) =>
      duration > Duration.zero ? duration : sermon.duration;

  void setPosition(Duration nextPosition) {
    if (!disposed && positionNotifier.value != nextPosition) {
      positionNotifier.value = nextPosition;
    }
  }

  void notify() {
    if (!disposed) {
      _onChanged();
    }
  }
}
