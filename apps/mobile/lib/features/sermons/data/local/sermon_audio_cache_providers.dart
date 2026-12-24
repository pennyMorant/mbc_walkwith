import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'sermon_audio_cache_manager.dart';

/// Created in `main.dart`, which resolves the app support directory and
/// starts loading the cache before the first screen.
final sermonAudioCacheManagerProvider = Provider<SermonAudioCacheManager>(
  (ref) => throw UnimplementedError(
    'SermonAudioCacheManager must be overridden at startup.',
  ),
);
