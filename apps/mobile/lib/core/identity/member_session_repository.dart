import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../api/api_error.dart';
import '../storage/session_store.dart';
import 'member_debug_session.dart';
import 'member_profile_field.dart';
import 'member_session_models.dart';
import 'member_session_response_parser.dart';
import 'pending_sign_out.dart';
import 'stored_member_session.dart';

export 'member_profile_field.dart';
export 'member_session_models.dart';
export 'member_session_notifier.dart';

final memberSessionRepositoryProvider = Provider<MemberSessionRepository>((
  ref,
) {
  return MemberSessionRepository(
    apiClient: ref.watch(apiClientProvider),
    sessionStore: ref.watch(sessionStoreProvider),
    pendingSignOut: ref.watch(pendingSignOutProvider),
  );
});

class MemberSessionRepository {
  const MemberSessionRepository({
    required this.apiClient,
    required this.sessionStore,
    this.pendingSignOut,
  });

  final ApiClient apiClient;
  final SessionStore sessionStore;

  /// Remembers a sign-out whose stored session could not be deleted.
  final PendingSignOut? pendingSignOut;
  static const _responseParser = MemberSessionResponseParser();

  Future<MemberSession> login({
    required String email,
    required String password,
  }) async {
    final response = await apiClient.postJsonMap('/member/auth/login', {
      'email': email,
      'password': password,
    });
    final session = _responseParser.sessionFromEnvelope(response);
    await _saveSession(session);
    return session;
  }

  Future<MemberRegistrationResult> signInWithFirebase({
    required String idToken,
  }) async {
    final response = await apiClient.postJsonMap('/member/auth/firebase', {
      'idToken': idToken,
    });
    final result = _responseParser.firebaseSignInFromEnvelope(response);
    if (result.session case final session?) {
      await _saveSession(session);
    }
    return result;
  }

  Future<MemberCodeRequestResult> requestPasswordReset({
    required String email,
  }) async {
    final response = await apiClient.postJsonMap(
      '/member/auth/password-reset/request',
      {'email': email},
    );
    return _responseParser.codeRequestFromEnvelope(response);
  }

  Future<void> confirmPasswordReset({
    required String challengeId,
    required String code,
    required String password,
  }) async {
    await apiClient.postJsonMap('/member/auth/password-reset/confirm', {
      'challengeId': challengeId,
      'code': code,
      'password': password,
    });
  }

  Future<MemberRegistrationResult> register({
    required String email,
    required String password,
  }) async {
    final response = await apiClient.postJsonMap('/member/auth/register', {
      'email': email,
      'password': password,
    });
    final result = _responseParser.registrationFromEnvelope(response);
    if (result.session case final session?) {
      await _saveSession(session);
    }
    return result;
  }

  Future<MemberRegistrationResult> verifyCode({
    required String challengeId,
    required String code,
    String? displayName,
  }) async {
    final response = await apiClient.postJsonMap('/member/auth/verify-code', {
      'challengeId': challengeId,
      'code': code,
      if (displayName != null && displayName.trim().isNotEmpty)
        'displayName': displayName.trim(),
    });
    final result = _responseParser.verificationFromEnvelope(response);
    if (result.session case final session?) {
      await _saveSession(session);
    }
    return result;
  }

  /// Restores this device's session for startup.
  ///
  /// A stored token with a cached profile returns at once, without the
  /// backend, and `verified` is false: pass it to [verifySession] afterwards.
  /// A token without a readable profile has nothing to show yet, so it is
  /// verified before this returns; when the backend cannot be reached, the
  /// [ApiError] fails restore rather than running as a guest for that token.
  /// Throws [StoredSessionUnreadable] when secure storage cannot be read.
  Future<({MemberSession? session, bool verified})> restoreSession() async {
    final debugSession = debugMemberSession(apiClient.config);
    if (debugSession != null) {
      return (session: debugSession, verified: true);
    }

    final String? accessToken;
    final String? rawProfile;
    try {
      accessToken = await sessionStore.readAccessToken();
      rawProfile = await sessionStore.readMemberProfileJson();
    } catch (error, stack) {
      // Keychain reads fail while the device is locked, for example when a
      // push wakes the App in the background. The stored session is kept, so
      // restoring again once storage can be read brings the member back.
      Error.throwWithStackTrace(StoredSessionUnreadable(error), stack);
    }
    if (accessToken == null) {
      if (rawProfile != null) {
        await sessionStore.clearMemberProfileJson();
      }
      return (session: null, verified: true);
    }
    if (pendingSignOut?.isPending ?? false) {
      // The member signed out, but the session could not be deleted then.
      await _revoke(accessToken);
      await _clearSession();
      return (session: null, verified: true);
    }

    final cachedProfile = await _readCachedProfile(rawProfile);
    if (cachedProfile == null) {
      return (session: await verifySession(accessToken), verified: true);
    }
    return (
      session: MemberSession(accessToken: accessToken, member: cachedProfile),
      verified: false,
    );
  }

  /// Checks [accessToken] with the backend and saves the canonical profile.
  ///
  /// Returns null and clears this device when the backend ended the session,
  /// and [cached] when the backend could not be reached; without [cached], the
  /// [ApiError] is rethrown, since there is no session to keep. A canonical
  /// profile equal to [cached]'s returns [cached] itself, so callers can skip
  /// an update that changes nothing.
  Future<MemberSession?> verifySession(
    String accessToken, {
    MemberSession? cached,
  }) async {
    try {
      final response = await apiClient.getJsonMapWithBearer(
        '/member/auth/me',
        accessToken,
      );
      final data = response['data'] as Map<String, Object?>? ?? const {};
      final freshProfile = MemberProfile.fromJson(
        data['member'] as Map<String, Object?>,
      );
      if (cached != null &&
          cached.accessToken == accessToken &&
          jsonEncode(cached.member.toJson()) ==
              jsonEncode(freshProfile.toJson())) {
        return cached;
      }
      final session = MemberSession(
        accessToken: accessToken,
        member: freshProfile,
      );
      // Signed out or switched accounts while this was checked.
      if (!await sessionStore.saveMemberSessionIfStored(session)) {
        return null;
      }
      return session;
    } on ApiError catch (error) {
      if (isTerminalMemberSessionError(error)) {
        await sessionStore.clearSessionIfStored(accessToken);
        return null;
      }
      if (cached == null) {
        rethrow;
      }
      return cached;
    }
  }

  Future<MemberProfile?> _readCachedProfile(String? rawProfile) async {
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
      await sessionStore.clearMemberProfileJson();
      return null;
    }
  }

  Future<void> logout(MemberSession session) async {
    if (!isDebugMemberSession(session, apiClient.config)) {
      await _revoke(session.accessToken);
    }
    await _clearSession();
  }

  Future<void> clearLocalSession() => _clearSession();

  Future<void> persistSession(MemberSession session) => _saveSession(session);

  Future<void> _revoke(String accessToken) async {
    try {
      await apiClient.postJsonMapWithBearer(
        '/member/auth/logout',
        const {},
        accessToken,
      );
    } catch (_) {
      // Signing out of this device must not depend on the backend: offline,
      // an already expired session or any other failure still signs out.
    }
  }

  /// Deletes the stored session. When secure storage fails, the sign-out is
  /// remembered ([PendingSignOut]) so no restore brings the member back, and
  /// the error is rethrown for the caller to report.
  Future<void> _clearSession() async {
    try {
      await sessionStore.clearSession();
    } catch (_) {
      await pendingSignOut?.remember();
      rethrow;
    }
    await pendingSignOut?.forget();
  }

  Future<void> _saveSession(MemberSession session) async {
    await sessionStore.saveMemberSession(session);
    await pendingSignOut?.forget();
  }

  /// Sends only [changes], the fields the member changed; the backend keeps
  /// every other field (see [MemberProfileField]).
  Future<MemberSession> updateProfile(
    MemberSession session,
    Map<MemberProfileField, Object?> changes,
  ) async {
    final response = await apiClient.patchJsonMapWithBearer(
      '/member/profile',
      memberProfileChangesRequest(changes),
      session.accessToken,
    );
    final data = response['data'] as Map<String, Object?>? ?? const {};
    final updated = MemberSession(
      accessToken: session.accessToken,
      member: MemberProfile.fromJson(data['member'] as Map<String, Object?>),
    );
    // A sign-out while the profile was saved keeps the member signed out.
    await sessionStore.saveMemberSessionIfStored(updated);
    return updated;
  }
}
