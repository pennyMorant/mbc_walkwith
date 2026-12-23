import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

/// A short cache for an `autoDispose` provider.
///
/// See `docs/architecture/app.md` for which providers stay alive and why.
extension ProviderCacheWindow on Ref {
  /// Keeps this provider for [window] after its last listener goes away,
  /// then lets it dispose.
  ///
  /// A listener that comes back within the window stops the countdown, and
  /// the countdown starts again when the last listener leaves. A one-off
  /// `read` counts as a listener that leaves at once. Invalidating the
  /// provider while nothing listens drops it at once, window and all; a change
  /// in what it watches rebuilds it before anyone reads it again.
  ///
  /// Call it in the provider body before any `await`. Riverpod does not allow
  /// `keepAlive` inside life-cycle callbacks, so the link is taken here and
  /// only the timer follows the listeners.
  void keepAliveFor(Duration window) {
    final link = keepAlive();
    Timer? countdown;
    onCancel(() {
      countdown?.cancel();
      countdown = Timer(window, link.close);
    });
    onResume(() => countdown?.cancel());
    onDispose(() => countdown?.cancel());
  }
}
