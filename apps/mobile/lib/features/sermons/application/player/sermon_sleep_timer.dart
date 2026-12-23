import 'dart:async';

import 'package:flutter/foundation.dart';

enum SermonSleepTimerMode { off, countdown, endOfSermon }

class SermonSleepTimerState {
  const SermonSleepTimerState._({
    required this.mode,
    this.remaining,
    this.presetMinutes,
  });

  const SermonSleepTimerState.off() : this._(mode: SermonSleepTimerMode.off);

  const SermonSleepTimerState.countdown(
    Duration remaining, {
    int? presetMinutes,
  }) : this._(
         mode: SermonSleepTimerMode.countdown,
         remaining: remaining,
         presetMinutes: presetMinutes,
       );

  const SermonSleepTimerState.endOfSermon()
    : this._(mode: SermonSleepTimerMode.endOfSermon);

  static const List<int> presetMinutesList = <int>[15, 30, 45, 60];

  final SermonSleepTimerMode mode;
  final Duration? remaining;
  final int? presetMinutes;

  bool get isActive => mode != SermonSleepTimerMode.off;

  @override
  bool operator ==(Object other) {
    return identical(this, other) ||
        other is SermonSleepTimerState &&
            other.mode == mode &&
            other.remaining == remaining &&
            other.presetMinutes == presetMinutes;
  }

  @override
  int get hashCode => Object.hash(mode, remaining, presetMinutes);
}

/// Counts a sleep timer down once a second, fades the volume over the last
/// few seconds, and asks the player to stop when it runs out.
class SermonSleepTimer {
  SermonSleepTimer({
    required bool Function() isPlaying,
    required void Function(double volume) setVolume,
    required Future<void> Function() onExpired,
  }) : _isPlaying = isPlaying,
       _setVolume = setVolume,
       _onExpired = onExpired;

  static const _fadeSeconds = 3;

  final bool Function() _isPlaying;
  final void Function(double volume) _setVolume;
  final Future<void> Function() _onExpired;

  final ValueNotifier<SermonSleepTimerState> state =
      ValueNotifier<SermonSleepTimerState>(const SermonSleepTimerState.off());

  Timer? _ticker;
  bool _disposed = false;

  /// Whether playback may run at full volume, that is, the timer is not in
  /// its final fade.
  bool get allowsFullVolume {
    final current = state.value;
    return current.mode != SermonSleepTimerMode.countdown ||
        (current.remaining?.inSeconds ?? 0) > _fadeSeconds;
  }

  void start(Duration duration, {int? presetMinutes}) {
    _stopTicker();
    if (_disposed) {
      return;
    }
    if (duration <= Duration.zero) {
      state.value = const SermonSleepTimerState.off();
      return;
    }
    state.value = SermonSleepTimerState.countdown(
      duration,
      presetMinutes: presetMinutes,
    );
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) => _tick());
  }

  void untilEndOfSermon() {
    _stopTicker();
    if (!_disposed) {
      state.value = const SermonSleepTimerState.endOfSermon();
    }
  }

  void cancel() {
    _stopTicker();
    if (!_disposed && state.value.isActive) {
      state.value = const SermonSleepTimerState.off();
    }
  }

  void dispose() {
    _disposed = true;
    _stopTicker();
    state.dispose();
  }

  void _tick() {
    final current = state.value;
    if (_disposed ||
        current.mode != SermonSleepTimerMode.countdown ||
        current.remaining == null) {
      _stopTicker();
      return;
    }
    final next = current.remaining! - const Duration(seconds: 1);
    if (next <= Duration.zero) {
      _stopTicker();
      state.value = const SermonSleepTimerState.off();
      unawaited(_onExpired());
      return;
    }
    state.value = SermonSleepTimerState.countdown(
      next,
      presetMinutes: current.presetMinutes,
    );
    if (_isPlaying() && next.inSeconds <= _fadeSeconds) {
      _setVolume(next.inSeconds / (_fadeSeconds + 1));
    }
  }

  void _stopTicker() {
    _ticker?.cancel();
    _ticker = null;
  }
}
