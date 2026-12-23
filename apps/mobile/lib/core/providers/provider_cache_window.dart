import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show KeepAliveLink;

/// A short cache for an `autoDispose` provider.
///
/// See `docs/architecture/app.md` for which providers stay alive and why.
extension ProviderCacheWindow on Ref {
  /// Keeps this provider for [window] after its last listener goes away,
  /// then lets it dispose.
  ///
  /// A listener that comes back within the window stops the countdown, and
  /// the countdown starts again when the last listener leaves. A paused
  /// listener (a consumer under another route or in an inactive tab) still
  /// holds the provider however long the pause lasts; the window starts again
  /// when it leaves, resumed or not. A one-off `read` counts as a listener
  /// that leaves at once. Invalidating the provider while nothing listens
  /// drops it at once, window and all; a change in what it watches rebuilds
  /// it before anyone reads it again.
  ///
  /// Call it in the provider body before any `await`.
  void keepAliveFor(Duration window) {
    KeepAliveLink? link = keepAlive();
    Timer? countdown;
    var disposed = false;

    // Riverpod pauses a provider whose listeners are all paused, so the
    // countdown can run out while a paused listener still holds it. The link
    // is then taken again for when that listener resumes or leaves. Riverpod
    // does not allow keepAlive inside life-cycle callbacks, so it is taken
    // right after the callback, before any dispose Riverpod schedules runs.
    void holdLink() {
      if (link != null) {
        return;
      }
      scheduleMicrotask(() {
        if (!disposed && link == null) {
          link = keepAlive();
        }
      });
    }

    void startCountdown() {
      holdLink();
      countdown?.cancel();
      countdown = Timer(window, () {
        link?.close();
        link = null;
      });
    }

    onCancel(startCountdown);
    // A listener that leaves while paused does not cancel the provider
    // again, so its leaving starts the window here.
    onRemoveListener(() {
      if (isPaused) {
        startCountdown();
      }
    });
    onResume(() {
      countdown?.cancel();
      holdLink();
    });
    onDispose(() {
      disposed = true;
      countdown?.cancel();
    });
  }
}
