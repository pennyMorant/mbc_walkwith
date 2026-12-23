import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../../../core/identity/local_account_key.dart';
import '../../../../core/media/app_media_session_provider.dart';
import '../../data/local/sermon_audio_cache_manager.dart';
import '../../data/player/sermon_audio_engine.dart';
import '../../data/sermon_progress_repository.dart';
import '../recent_played_sermon_provider.dart';
import 'sermon_player_session.dart';

/// Creates the platform audio engine; tests replace it with a fake engine.
final sermonAudioEngineFactoryProvider = Provider<SermonAudioEngine Function()>(
  (ref) =>
      () => JustAudioSermonAudioEngine(
        mediaSession: ref.read(appMediaSessionProvider),
        audioCacheManager: ref.read(sermonAudioCacheManagerProvider),
      ),
);

final sermonPlayerSessionProvider = Provider<SermonPlayerSession>((ref) {
  // Keep the progress repository once it is first used and follow later
  // replacements: the session saves its final position while being disposed,
  // when `ref` can no longer be used.
  SermonProgressRepository? progressRepository;
  ref.listen<SermonProgressRepository>(
    sermonProgressRepositoryProvider,
    (_, next) => progressRepository = next,
    onError: (_, _) {},
  );
  final session = SermonPlayerSession(
    repository: () {
      final SermonProgressRepository current =
          progressRepository ?? ref.read(sermonProgressRepositoryProvider);
      progressRepository = current;
      return current;
    },
    errorReporter: ref.read(appErrorReporterProvider),
    audioEngineFactory: ref.read(sermonAudioEngineFactoryProvider),
    onRecentPlayedChanged: (sermonId) {
      if (ref.mounted) {
        ref.read(recentPlayedSermonIdProvider.notifier).setCurrent(sermonId);
      }
    },
  );
  // Playback belongs to the account that started it.
  ref.listen<AsyncValue<String>>(localAccountKeyProvider, (previous, next) {
    final before = previous?.value;
    final after = next.value;
    if (before != null && after != null && before != after) {
      unawaited(session.releaseForAccountChange(before));
    }
  });
  ref.onDispose(session.dispose);
  return session;
});
