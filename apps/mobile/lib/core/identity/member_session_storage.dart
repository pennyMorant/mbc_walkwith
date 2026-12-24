import '../storage/session_store.dart';
import 'member_session_models.dart';
import 'pending_sign_out.dart';
import 'stored_member_session.dart';

/// The member session stored on this device, and a sign-out this device
/// could not finish ([PendingSignOut]).
class MemberSessionStorage {
  MemberSessionStorage(this._store, this._pendingSignOut);

  final SessionStore _store;

  /// Remembers a sign-out whose stored session could not be deleted.
  final PendingSignOut? _pendingSignOut;

  /// Stores a session the backend just issued, which ends a pending
  /// sign-out.
  Future<void> save(MemberSession session) async {
    await _store.saveMemberSession(session);
    await _pendingSignOut?.forget();
  }

  /// Deletes the stored session. When secure storage fails, the sign-out is
  /// remembered ([PendingSignOut]) so no restore brings the member back, and
  /// the error is rethrown for the caller to report.
  Future<void> clear() async {
    try {
      await _store.clearSession();
    } catch (_) {
      await _pendingSignOut?.remember();
      rethrow;
    }
    await _pendingSignOut?.forget();
  }
}
