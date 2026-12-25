import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_error.dart';
import '../storage/session_store.dart';
import 'member_session_models.dart';
import 'pending_sign_out.dart';

/// The App's one [MemberSessionStorage]. Every `MemberSessionRepository`
/// writes through it, so a repository rebuilt (a new API client) while the
/// previous one's write runs still waits its turn. It depends only on the
/// secure store and the pending sign-out flag.
final memberSessionStorageProvider = Provider<MemberSessionStorage>((ref) {
  return MemberSessionStorage(
    ref.watch(sessionStoreProvider),
    ref.watch(pendingSignOutProvider),
  );
});

/// The member session stored on this device, and a sign-out this device
/// could not finish ([PendingSignOut]).
///
/// Every change runs in turn, in the order it was asked for: one starts only
/// after the one before it finished. A check-and-write ([saveIfStored],
/// [clearIfStored]) reads the stored token and writes in two secure storage
/// calls; in turn, a sign-out's delete cannot land between them and have a
/// response that answered during the sign-out write the token back. The turn
/// belongs to this object, so the App keeps one ([memberSessionStorageProvider]).
class MemberSessionStorage {
  MemberSessionStorage(this._store, [this._pendingSignOut]);

  final SessionStore _store;

  /// Remembers a sign-out whose stored session could not be deleted.
  final PendingSignOut? _pendingSignOut;

  Future<void> _last = Future<void>.value();

  /// The last token stored since the App started; null while the stored
  /// session is the one an earlier start left.
  String? _savedToken;

  /// Whether a sign-out this device could not finish is pending.
  bool get isSignOutPending => _pendingSignOut?.isPending ?? false;

  /// Reads the stored token and profile JSON, outside the turn: restore
  /// reads them once at startup. Throws what secure storage throws.
  Future<({String? accessToken, String? rawProfile})> read() async {
    final accessToken = await _store.readAccessToken();
    final rawProfile = await _store.readMemberProfileJson();
    return (accessToken: accessToken, rawProfile: rawProfile);
  }

  /// Stores a session the backend just issued, which ends a pending
  /// sign-out.
  Future<void> save(MemberSession session) => _inTurn(() async {
    await _write(session);
    await _pendingSignOut?.forget();
  });

  /// Saves [session] while this device still stores its token, and returns
  /// whether it did. A response that answers after the member signed out or
  /// switched accounts must not store its session again: the next start
  /// would restore the signed-out member.
  Future<bool> saveIfStored(MemberSession session) => _inTurn(() async {
    if (await _store.readAccessToken() != session.accessToken) {
      return false;
    }
    await _write(session);
    return true;
  });

  /// Deletes the stored session. When secure storage fails, the sign-out is
  /// remembered ([PendingSignOut]) so no restore brings the member back, and
  /// the error is rethrown for the caller to report. A delete that fails
  /// while a sign-out is already pending is not thrown again: the failure
  /// that left it pending was reported, and every start deletes it again.
  Future<void> clear() => _inTurn(_clear);

  /// Clears the stored session while it still holds [accessToken], as
  /// [clear] does: also when secure storage cannot be read, the sign-out is
  /// remembered and the error rethrown. Not when this App start stored
  /// another session, though: a newer sign-in is never signed out by an older
  /// token's rejection.
  Future<void> clearIfStored(String accessToken) => _inTurn(() async {
    final String? stored;
    try {
      stored = await _store.readAccessToken();
    } catch (_) {
      if (_savedToken == null || _savedToken == accessToken) {
        await _pendingSignOut?.remember();
      }
      rethrow;
    }
    if (stored == accessToken) {
      await _clear();
    }
  });

  Future<void> _clear() async {
    try {
      await _store.clearSession();
    } catch (_) {
      if (_pendingSignOut?.isPending ?? false) {
        return;
      }
      await _pendingSignOut?.remember();
      rethrow;
    }
    await _pendingSignOut?.forget();
  }

  /// Drops a cached profile that has no token or no longer decodes.
  Future<void> clearProfile() => _inTurn(_store.clearMemberProfileJson);

  /// Decodes [rawProfile], the stored profile JSON; null when there is none.
  /// A profile that no longer decodes is dropped.
  Future<MemberProfile?> readCachedProfile(String? rawProfile) async {
    if (rawProfile == null) {
      return null;
    }
    try {
      final decoded = jsonDecode(rawProfile);
      if (decoded is! Map<String, Object?>) {
        throw const FormatException('Member profile cache is not an object.');
      }
      return MemberProfile.fromJson(decoded);
    } catch (_) {
      // A cached profile that no longer decodes (bad JSON, or a field of the
      // wrong type after the profile format changed) is dropped; restore then
      // loads the canonical profile from the backend.
      await clearProfile();
      return null;
    }
  }

  Future<void> _write(MemberSession session) async {
    await _store.writeAccessToken(session.accessToken);
    _savedToken = session.accessToken;
    await _store.writeMemberProfileJson(jsonEncode(session.member.toJson()));
  }

  Future<T> _inTurn<T>(Future<T> Function() change) {
    final result = _last.then((_) => change());
    _last = result.then<void>((_) {}, onError: (Object _) {});
    return result;
  }
}

/// Whether the backend ended the session for good, so the device signs out.
bool isTerminalMemberSessionError(ApiError error) {
  return error.isAuthenticationRequired ||
      error.isPermissionDenied ||
      error.hasCode(const {
        'member_session_invalid',
        'member_account_inactive',
        'member_auth_required',
      });
}
