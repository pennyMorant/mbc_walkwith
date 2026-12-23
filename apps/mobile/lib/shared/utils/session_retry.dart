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
  if (ref.read(memberSessionProvider).hasError) {
    ref.invalidate(memberSessionProvider);
  }
}
