import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'sermon_audio_cache_manager.dart';

/// Created in `main.dart`, which resolves the app support directory and
/// starts loading the cache before the first screen.
final sermonAudioCacheManagerProvider = Provider<SermonAudioCacheManager>(
  (ref) => throw UnimplementedError(
    'SermonAudioCacheManager must be overridden at startup.',
  ),
);

typedef SermonAudioDownloadQuery = ({String sermonId, String? audioUrl});

/// One entry per sermon row on screen. It is released with the row, which
/// also ends its subscription to the cache manager's change stream.
final sermonAudioDownloadProvider = StreamProvider.autoDispose
    .family<SermonAudioDownloadState, SermonAudioDownloadQuery>((ref, query) {
      return ref
          .watch(sermonAudioCacheManagerProvider)
          .watchState(query.sermonId, expectedUrl: query.audioUrl);
    });

final sermonAudioCacheStatsProvider = StreamProvider<SermonAudioCacheStats>((
  ref,
) {
  return ref.watch(sermonAudioCacheManagerProvider).watchStats();
});
