import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/local/sermon_audio_cache_providers.dart';
import '../domain/sermon_offline_audio.dart';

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
