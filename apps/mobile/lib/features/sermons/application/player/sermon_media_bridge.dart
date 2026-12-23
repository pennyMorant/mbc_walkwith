import 'package:audio_service/audio_service.dart';

import '../../../../core/media/app_media_session.dart';
import '../../domain/sermon.dart';
import 'sermon_playback_state.dart';

const _defaultSermonArtworkAssetUri =
    'asset:///assets/sermons/default_sermon_artwork.png';

/// The sermon on the lock screen, the notification, Control Center and
/// headset buttons. System commands reach the `SermonPlayerSession` through
/// this bridge, never the audio engine, so they keep what the session owns:
/// the account the playback belongs to, user-seek tracking, the restart of a
/// completed sermon and the sleep timer's volume.
class SermonMediaBridge {
  /// Play resumes through [onTogglePlayback] when [isPlaying] is false, the
  /// same path as the in-App button. Stop, also sent when another owner
  /// (Bible reading aloud) takes the controls, pauses and leaves them.
  SermonMediaBridge({
    required AppMediaSession? mediaSession,
    required bool Function() isPlaying,
    required Future<void> Function() onTogglePlayback,
    required Future<void> Function() onPause,
    required Future<void> Function(Duration position) onSeek,
    required Future<void> Function(Duration offset) onSeekRelative,
  }) : _mediaSession = mediaSession {
    _delegate = _SermonMediaDelegate(
      onPlay: () async {
        if (!isPlaying()) {
          await onTogglePlayback();
        }
      },
      onPause: onPause,
      onStop: () async {
        await onPause();
        release();
      },
      onSeek: onSeek,
      onSeekRelative: onSeekRelative,
    );
  }

  final AppMediaSession? _mediaSession;
  late final AppMediaSessionDelegate _delegate;

  bool get _isActive => _mediaSession?.activeOwner == AppMediaOwner.sermon;

  /// Shows [sermon] on the system controls and routes their commands here.
  /// False when another start (Bible reading aloud) took the session
  /// meanwhile, or [stillWanted] no longer holds once it is shown (the
  /// account changed); playback must not start then.
  Future<bool> activate(
    Sermon sermon, {
    required bool Function() stillWanted,
  }) async {
    final mediaSession = _mediaSession;
    if (mediaSession == null) {
      return stillWanted();
    }
    final activated = await mediaSession.activate(
      owner: AppMediaOwner.sermon,
      delegate: _delegate,
      profile: AppMediaControlProfile.sermon,
      item: _mediaItemFor(sermon),
    );
    if (activated && !stillWanted()) {
      release();
      return false;
    }
    return activated;
  }

  /// Publishes the session's playback state while the sermon owns the system
  /// controls.
  void sync(SermonPlaybackState state) {
    final mediaSession = _mediaSession;
    if (mediaSession == null || !_isActive) {
      return;
    }
    mediaSession.publishState(
      owner: AppMediaOwner.sermon,
      playing: state.isPlaying,
      processingState: state.isLoadingSource
          ? AudioProcessingState.loading
          : state.isBuffering
          ? AudioProcessingState.buffering
          : state.isCompleted
          ? AudioProcessingState.completed
          : AudioProcessingState.ready,
      position: state.position,
      speed: state.speed,
    );
  }

  /// Takes the sermon off the system controls; their buttons no longer reach
  /// the session.
  void release() {
    _mediaSession?.release(AppMediaOwner.sermon);
  }

  MediaItem _mediaItemFor(Sermon sermon) {
    return MediaItem(
      id: 'sermon:${sermon.id}',
      title: sermon.title,
      artist: sermon.speaker,
      album: sermon.series,
      duration: sermon.duration,
      artUri: _sermonArtworkUri(sermon),
    );
  }
}

Uri _sermonArtworkUri(Sermon sermon) {
  final thumbnailUrl = sermon.thumbnailUrl?.trim();
  if (thumbnailUrl != null && thumbnailUrl.isNotEmpty) {
    final uri = Uri.tryParse(thumbnailUrl);
    if (uri != null) {
      return uri;
    }
  }
  return Uri.parse(_defaultSermonArtworkAssetUri);
}

class _SermonMediaDelegate implements AppMediaSessionDelegate {
  const _SermonMediaDelegate({
    required Future<void> Function() onPlay,
    required Future<void> Function() onPause,
    required Future<void> Function() onStop,
    required Future<void> Function(Duration position) onSeek,
    required Future<void> Function(Duration offset) onSeekRelative,
  }) : _onPlay = onPlay,
       _onPause = onPause,
       _onStop = onStop,
       _onSeek = onSeek,
       _onSeekRelative = onSeekRelative;

  static const _skip = Duration(seconds: 15);

  final Future<void> Function() _onPlay;
  final Future<void> Function() _onPause;
  final Future<void> Function() _onStop;
  final Future<void> Function(Duration position) _onSeek;
  final Future<void> Function(Duration offset) _onSeekRelative;

  @override
  Future<void> play() => _onPlay();

  @override
  Future<void> pause() => _onPause();

  @override
  Future<void> stop() => _onStop();

  @override
  Future<void> seek(Duration position) => _onSeek(position);

  @override
  Future<void> rewind() => _onSeekRelative(-_skip);

  @override
  Future<void> fastForward() => _onSeekRelative(_skip);

  @override
  Future<void> skipToPrevious() => rewind();

  @override
  Future<void> skipToNext() => fastForward();
}
