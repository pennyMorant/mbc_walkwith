import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show ProviderOrFamily;

import '../../core/identity/member_session_notifier.dart';

/// Loads [provider] again for a screen's retry button.
///
/// Data that waits on the current member fails with the session restore, and
/// reloading that data alone awaits the same failed restore again. When the
/// restore failed, this restores the session again as well, which reloads
/// every provider that waits on it.
void retryAfterSessionError(WidgetRef ref, ProviderOrFamily provider) {
  restoreSessionAgainIfFailed(ref);
  ref.invalidate(provider);
}

/// Restores the session again when the last restore failed, for example
/// because secure storage could not be read while the device was locked.
void restoreSessionAgainIfFailed(WidgetRef ref) {
  if (_restoreFailed(ref)) {
    ref.invalidate(memberSessionProvider);
  }
}

/// Pull to refresh for data that waits on the current member: when the last
/// restore failed, restores the session again and returns its future, or null
/// when the session is fine and the caller refreshes its data as usual.
///
/// Refreshing that data now would only await the failed restore again; every
/// provider that waits on the session reloads once it is restored.
Future<void>? restoreSessionForRefresh(WidgetRef ref) {
  if (!_restoreFailed(ref)) {
    return null;
  }
  ref.invalidate(memberSessionProvider);
  return ref
      .read(memberSessionProvider.future)
      .then<void>(
        (_) {},
        // A restore that fails again is reported by the session owner and
        // shown by the screen; the refresh indicator only has to stop.
        onError: (Object _) {},
      );
}

/// The last restore failed and none is running: a restore that is running
/// again still carries the previous error while it loads.
bool _restoreFailed(WidgetRef ref) {
  final session = ref.read(memberSessionProvider);
  return session.hasError && !session.isLoading;
}
