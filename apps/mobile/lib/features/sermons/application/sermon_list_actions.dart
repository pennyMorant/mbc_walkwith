import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/sermons_repository.dart';
import '../domain/sermon_list_request.dart';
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
}
