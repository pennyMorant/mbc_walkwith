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
