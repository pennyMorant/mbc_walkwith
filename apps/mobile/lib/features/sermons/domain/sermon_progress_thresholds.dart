abstract final class SermonProgressThresholds {
  static const Duration resumeMinimum = Duration(seconds: 5);
  static const Duration completionTail = Duration(seconds: 15);
  static const List<double> allowedSpeeds = <double>[1.0, 1.25, 1.5, 2.0];

  static bool isCompleted({
    required Duration duration,
    required Duration position,
  }) {
    if (duration <= Duration.zero) {
      return false;
    }
    return position >= duration - completionTail;
  }

  static bool hasResumableProgress({
    required Duration duration,
    required Duration position,
  }) {
    if (duration <= Duration.zero) {
      return false;
    }
    return position > resumeMinimum &&
        !isCompleted(duration: duration, position: position);
  }
}
