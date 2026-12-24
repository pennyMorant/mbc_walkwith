import 'sermon.dart';
import 'sermon_progress_thresholds.dart';

/// What the sermon player holds, as the sermons list shows it.
class SermonPlayerSnapshot {
  const SermonPlayerSnapshot({
    this.sermon,
    this.isPlaying = false,
    this.isPaused = false,
    this.isLoadingSource = false,
    this.isBuffering = false,
    this.hasLoadError = false,
    this.isCompleted = false,
  });

  static const idle = SermonPlayerSnapshot();

  /// The sermon loaded in the player, if any.
  final Sermon? sermon;
  final bool isPlaying;

  /// The member played it and it stopped partway; a sermon the player only
  /// loaded (its detail page was opened) is not paused.
  final bool isPaused;
  final bool isLoadingSource;
  final bool isBuffering;
  final bool hasLoadError;
  final bool isCompleted;

  bool holds(Sermon sermon) => this.sermon?.id == sermon.id;

  SermonPlaybackStatus statusOf(Sermon sermon) {
    if (!holds(sermon)) {
      return SermonPlaybackStatus.none;
    }
    if (isPlaying) {
      return SermonPlaybackStatus.playing;
    }
    return isPaused ? SermonPlaybackStatus.paused : SermonPlaybackStatus.none;
  }
}

enum SermonPlaybackStatus { none, playing, paused }

enum SermonFocusKind { playing, paused, continueListening, latest }

/// The one sermon the recent list features above its cards, and why.
class SermonFocus {
  const SermonFocus({
    required this.sermon,
    required this.kind,
    this.isFinished = false,
  });

  final Sermon sermon;
  final SermonFocusKind kind;

  /// The latest sermon, which the member already listened to the end.
  final bool isFinished;

  /// [recent] without the featured sermon: the cards under the focus card
  /// never repeat it.
  List<Sermon> othersIn(List<Sermon> recent) => [
    for (final other in recent)
      if (other.id != sermon.id) other,
  ];
}

/// Picks the featured sermon: the one in the player while it plays or is
/// paused; else the account's recently played sermon while its saved
/// position is partway through; else the newest of [recent]. Nothing when
/// [recent] is empty.
///
/// [recentPlayedPosition] and [latestPosition] are the saved positions of
/// [recentPlayed] and of the newest sermon. Completion clears a saved
/// position, so a finished sermon is known from the player while it is still
/// loaded, or from a position saved inside the completion tail.
SermonFocus? pickSermonFocus({
  required List<Sermon> recent,
  required SermonPlayerSnapshot player,
  Sermon? recentPlayed,
  Duration recentPlayedPosition = Duration.zero,
  Duration latestPosition = Duration.zero,
}) {
  if (recent.isEmpty) {
    return null;
  }
  final loaded = player.sermon;
  if (loaded != null && loaded.hasAudio) {
    if (player.isPlaying) {
      return SermonFocus(sermon: loaded, kind: SermonFocusKind.playing);
    }
    if (player.isPaused) {
      return SermonFocus(sermon: loaded, kind: SermonFocusKind.paused);
    }
  }
  if (recentPlayed != null &&
      recentPlayed.hasAudio &&
      SermonProgressThresholds.hasResumableProgress(
        duration: recentPlayed.duration,
        position: recentPlayedPosition,
      )) {
    return SermonFocus(
      sermon: recentPlayed,
      kind: SermonFocusKind.continueListening,
    );
  }
  final latest = recent.first;
  final finished =
      (player.holds(latest) && player.isCompleted) ||
      SermonProgressThresholds.isCompleted(
        duration: latest.duration,
        position: latestPosition,
      );
  return SermonFocus(
    sermon: latest,
    kind: SermonFocusKind.latest,
    isFinished: latest.hasAudio && finished,
  );
}
