import 'package:audio_session/audio_session.dart';
import 'package:just_audio/just_audio.dart';

import '../../domain/sermon.dart';
import '../local/sermon_audio_cache_manager.dart';

class SermonAudioEngineState {
  const SermonAudioEngineState({
    required this.isPlaying,
    required this.isBuffering,
    required this.isCompleted,
  });

  final bool isPlaying;
  final bool isBuffering;
  final bool isCompleted;
}

abstract class SermonVolumeControllable {
  Future<void> setVolume(double volume);
}

abstract class SermonAudioEngine {
  Stream<Duration> get positionStream;

  Stream<Duration?> get durationStream;

  Stream<SermonAudioEngineState> get stateStream;

  /// Failures of the loaded source while it plays, such as the network
  /// dropping mid-stream. A failed [setSource] throws instead.
  Stream<Object> get errorStream;

  Future<Duration?> setSource(Sermon sermon, {required double speed});

  Future<void> setSpeed(double speed);

  Future<void> play();

  Future<void> pause();

  Future<void> stop();

  Future<void> seek(Duration position);

  Future<void> dispose();
}

/// Plays sermon audio with just_audio. It does not touch the system media
/// controls: `SermonPlayerSession` owns them, so lock-screen and headset
/// commands go through the session rather than straight to the player.
class JustAudioSermonAudioEngine
    implements SermonAudioEngine, SermonVolumeControllable {
  JustAudioSermonAudioEngine({
    AudioPlayer? player,
    SermonAudioCacheManager? audioCacheManager,
  }) : _audioCacheManager = audioCacheManager,
       _player =
           player ??
           AudioPlayer(
             userAgent: 'MBCWalkWith/1.0 sermon-audio',
             handleInterruptions: true,
             handleAudioSessionActivation: true,
           );

  final AudioPlayer _player;
  final SermonAudioCacheManager? _audioCacheManager;

  @override
  Stream<Duration> get positionStream => _player.positionStream;

  @override
  Stream<Duration?> get durationStream => _player.durationStream;

  @override
  Stream<SermonAudioEngineState> get stateStream =>
      _player.playerStateStream.map(_mapPlayerState);

  /// just_audio reports a playback failure only here: the player goes idle
  /// and still says it is playing.
  @override
  Stream<Object> get errorStream => _player.errorStream;

  @override
  Future<Duration?> setSource(Sermon sermon, {required double speed}) async {
    final audioUrl = sermon.audioUrl;
    if (audioUrl == null || audioUrl.isEmpty) {
      await stop();
      return null;
    }

    await _configureAudioSession();
    await setSpeed(speed);
    final localFile = await _audioCacheManager?.resolveLocalFile(
      sermon.id,
      expectedUrl: audioUrl,
    );
    final source = localFile != null
        ? AudioSource.file(localFile.path)
        : AudioSource.uri(Uri.parse(audioUrl));
    return _player.setAudioSource(source);
  }

  @override
  Future<void> setSpeed(double speed) {
    return _player.setSpeed(speed);
  }

  @override
  Future<void> setVolume(double volume) {
    return _player.setVolume(volume.clamp(0.0, 1.0));
  }

  @override
  Future<void> play() {
    return _player.play();
  }

  @override
  Future<void> pause() {
    return _player.pause();
  }

  @override
  Future<void> stop() {
    return _player.stop();
  }

  @override
  Future<void> seek(Duration position) {
    return _player.seek(position);
  }

  @override
  Future<void> dispose() {
    return _player.dispose();
  }
}

Future<void> _configureAudioSession() async {
  final session = await AudioSession.instance;
  await session.configure(const AudioSessionConfiguration.speech());
}

SermonAudioEngineState _mapPlayerState(PlayerState state) {
  final processingState = state.processingState;
  return SermonAudioEngineState(
    isPlaying: state.playing,
    isBuffering:
        processingState == ProcessingState.loading ||
        processingState == ProcessingState.buffering,
    isCompleted: processingState == ProcessingState.completed,
  );
}
