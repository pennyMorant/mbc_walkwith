import 'dart:convert';

import '../api/api_error.dart';
import '../storage/session_store.dart';
import 'member_session_models.dart';

/// Writes the member session to secure storage.
///
/// A response that answers after the member signed out or switched accounts
/// must not store its session again: the next start would restore the
/// signed-out member. Writes made from such a response go through the
/// `IfStored` variants, which act only while this device still stores the
/// response's token.
extension StoredMemberSession on SessionStore {
  Future<void> saveMemberSession(MemberSession session) async {
    await writeAccessToken(session.accessToken);
    await writeMemberProfileJson(jsonEncode(session.member.toJson()));
  }

  /// Saves [session] while this device still stores its token, and returns
  /// whether it did.
  Future<bool> saveMemberSessionIfStored(MemberSession session) async {
    if (await readAccessToken() != session.accessToken) {
      return false;
    }
    await saveMemberSession(session);
    return true;
  }

  /// Clears the stored session while it still holds [accessToken].
  Future<void> clearSessionIfStored(String accessToken) async {
    if (await readAccessToken() == accessToken) {
      await clearSession();
    }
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
