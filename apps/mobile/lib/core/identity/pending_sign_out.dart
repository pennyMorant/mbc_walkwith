import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../storage/shared_preferences_provider.dart';

final pendingSignOutProvider = Provider<PendingSignOut>((ref) {
  // Read when a restore or sign-out needs it, not when the session owner is
  // built: screens tested without SharedPreferences still build it.
  return PendingSignOut(() => ref.read(sharedPreferencesProvider));
});

/// A sign-out this device could not finish: secure storage failed to delete
/// the session (for example while the keychain is locked), and the backend
/// may not have revoked the token either (offline). Until the stored session
/// is gone, a restore must not bring that member back; it revokes the token
/// again and clears the session instead (`MemberSessionRepository`).
///
/// Kept in SharedPreferences, outside the secure storage that failed. It
/// holds no token, only that a sign-out is pending. A later sign-in that
/// stores its own session ends it.
class PendingSignOut {
  const PendingSignOut(this._preferences);

  static const _key = 'member_sign_out_pending';

  final SharedPreferences Function() _preferences;

  bool get isPending => _preferences().getBool(_key) ?? false;

  Future<void> remember() => _preferences().setBool(_key, true);

  Future<void> forget() async {
    if (isPending) {
      await _preferences().remove(_key);
    }
  }
}
