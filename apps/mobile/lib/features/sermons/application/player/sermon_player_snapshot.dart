import '../../domain/sermon_focus.dart';
import 'sermon_player_session.dart';

extension SermonPlayerSnapshotReading on SermonPlayerSession {
  /// The player as the sermons list shows it. A loaded sermon counts as
  /// paused only when it is [recentPlayedSermonId] (the member played it, not
  /// just opened its detail page, which loads it too), it stopped partway,
  /// and its audio is loaded for the account using the App.
  SermonPlayerSnapshot snapshot({String? recentPlayedSermonId}) {
    final sermon = currentSermon;
    if (sermon == null) {
      return SermonPlayerSnapshot.idle;
    }
    return SermonPlayerSnapshot(
      sermon: sermon,
      isPlaying: isPlaying,
      isPaused:
          !isPlaying &&
          !isCompleted &&
          loadError == null &&
          loadedUrl != null &&
          position > Duration.zero &&
          sermon.id == recentPlayedSermonId,
      isLoadingSource: isLoadingSource,
      isBuffering: isBuffering,
      hasLoadError: loadError != null,
      isCompleted: isCompleted,
    );
  }
}
