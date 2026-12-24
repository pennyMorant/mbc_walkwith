import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/sermons_repository.dart';
import '../domain/sermon.dart';
import '../domain/sermon_list_request.dart';
import 'player/sermon_player_session_provider.dart';
import 'sermon_providers.dart';

final sermonListActionsProvider = Provider<SermonListActions>(
  (ref) => SermonListActions(ref),
);

class SermonListActions {
  SermonListActions(this._ref);

  final Ref _ref;

  /// Fetches [request] from the server into the local cache, then reloads
  /// the list. A failed fetch still reloads the cached list and rethrows.
  Future<void> refresh(SermonListRequest request) async {
    try {
      await _ref.read(sermonsRepositoryProvider).getSermons(request: request);
    } finally {
      _ref.invalidate(sermonsProvider(request));
    }
  }

  /// Plays [sermon] from the list, or pauses it while it plays. It takes the
  /// detail page's path through the one player session: loading the source
  /// restores the account's saved (or newer server) position, and playing
  /// records the recently played sermon and takes the system media
  /// controls for that account. A source that cannot load is left showing
  /// its error, as the detail page's play button is.
  Future<void> togglePlayback(Sermon sermon) async {
    final session = _ref.read(sermonPlayerSessionProvider);
    await session.update(sermon: sermon);
    if (session.loadError != null || session.currentSermonId != sermon.id) {
      return;
    }
    await session.togglePlayback();
  }

  /// Loads [sermon]'s audio again after it could not be loaded, then plays
  /// it: the member's last request was to play.
  Future<void> retryPlayback(Sermon sermon) async {
    final session = _ref.read(sermonPlayerSessionProvider);
    await session.update(sermon: sermon, reloadSource: true);
    if (session.loadError != null || session.currentSermonId != sermon.id) {
      return;
    }
    await session.togglePlayback();
  }
}
