import 'dart:async';
import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../api/api_error.dart';
import '../diagnostics/app_error_reporter.dart';
import '../diagnostics/unexpected_error_reporting.dart';
import 'member_auth_code_limit.dart';
import 'member_debug_session.dart';
import 'member_profile_field.dart';
import 'member_session_models.dart';
import 'member_session_response_parser.dart';
import 'member_session_storage.dart';
import 'pending_sign_out.dart';

export 'member_profile_field.dart';
export 'member_session_models.dart';
export 'member_session_notifier.dart';
export 'member_session_storage.dart' show MemberSessionStorage;

final memberSessionRepositoryProvider = Provider<MemberSessionRepository>((
  ref,
) {
  return MemberSessionRepository(
    apiClient: ref.watch(apiClientProvider),
    storage: ref.watch(memberSessionStorageProvider),
    errorReporter: ref.watch(appErrorReporterProvider),
  );
});

class MemberSessionRepository {
  MemberSessionRepository({
    required this.apiClient,
    required MemberSessionStorage storage,
    required this.errorReporter,
  }) : _storage = storage;

  final ApiClient apiClient;
  final AppErrorReporter errorReporter;

  /// The stored session, shared by every repository the App builds
  /// ([memberSessionStorageProvider]).
  final MemberSessionStorage _storage;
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
    memberAuthCodeLimit.check(code);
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
    memberAuthCodeLimit.check(code);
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
  /// After a sign-out this device could not finish ([PendingSignOut]) it is
  /// a guest, without waiting for the backend.
  /// Throws [StoredSessionUnreadable] when secure storage cannot be read.
  Future<({MemberSession? session, bool verified})> restoreSession() async {
    final debugSession = debugMemberSession(apiClient.config);
    if (debugSession != null) {
      return (session: debugSession, verified: true);
    }

    final String? accessToken;
    final String? rawProfile;
    try {
      (:accessToken, :rawProfile) = await _storage.read();
    } catch (error, stack) {
      // Keychain reads fail while the device is locked, for example when a
      // push wakes the App in the background. The stored session is kept, so
      // restoring again once storage can be read brings the member back.
      Error.throwWithStackTrace(StoredSessionUnreadable(error), stack);
    }
    if (accessToken == null) {
      if (rawProfile != null) {
        await _storage.clearProfile();
      }
      return (session: null, verified: true);
    }
    if (_storage.isSignOutPending) {
      // The member signed out, but the session could not be deleted then.
      // The stored token is disowned, so this is a guest at once: the
      // backend revokes it again in the background, and a session that still
      // cannot be deleted stays pending for the next start.
      unawaited(_revoke(accessToken));
      try {
        await _clearSession();
      } catch (_) {
        // The sign-out that left it was reported; every start retries it.
      }
      return (session: null, verified: true);
    }

    final cachedProfile = await _storage.readCachedProfile(rawProfile);
    if (cachedProfile == null) {
      final session = await verifySession(accessToken);
      // Signed out or switched accounts while this was checked.
      final stored = session != null && await _storage.saveIfStored(session);
      return (session: stored ? session : null, verified: true);
    }
    return (
      session: MemberSession(accessToken: accessToken, member: cachedProfile),
      verified: false,
    );
  }

  /// Checks [accessToken] with the backend and returns the canonical
  /// session, which the caller stores when it adopts it
  /// ([saveSessionIfStored]): a profile saved while this was checked is
  /// newer than the answer.
  ///
  /// Returns null and clears this device when the backend ended the session,
  /// and [cached] when the backend could not be reached; without [cached], the
  /// [ApiError] is rethrown, since there is no session to keep. A failed
  /// clear is remembered ([PendingSignOut]) and reported here. A canonical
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
      final freshProfile = _responseParser.memberFromEnvelope(response);
      if (cached != null &&
          cached.accessToken == accessToken &&
          jsonEncode(cached.member.toJson()) ==
              jsonEncode(freshProfile.toJson())) {
        return cached;
      }
      return MemberSession(accessToken: accessToken, member: freshProfile);
    } on ApiError catch (error) {
      if (isTerminalMemberSessionError(error)) {
        try {
          await _storage.clearIfStored(accessToken);
        } catch (clearError, stack) {
          // The backend ended the session, so this device is a guest: no
          // restore brings the member back while the sign-out is pending.
          errorReporter.reportUnlessExpected(
            clearError,
            stack,
            context: 'clearing a rejected member session',
          );
        }
        return null;
      }
      if (cached == null) {
        rethrow;
      }
      return cached;
    }
  }

  Future<void> logout(MemberSession session) async {
    if (!isDebugMemberSession(session, apiClient.config)) {
      await _revoke(session.accessToken);
    }
    await _clearSession();
  }

  Future<void> clearLocalSession() => _clearSession();

  /// Clears the stored session while it still holds [accessToken], as
  /// [clearLocalSession] does; a newer session stored meanwhile is kept.
  Future<void> clearLocalSessionIfStored(String accessToken) =>
      _storage.clearIfStored(accessToken);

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

  Future<void> _clearSession() => _storage.clear();

  Future<void> _saveSession(MemberSession session) => _storage.save(session);

  /// Sends only [changes], the fields the member changed; the backend keeps
  /// every other field (see [MemberProfileField]). Returns the session with
  /// the backend's profile, for the session owner to adopt and store.
  Future<MemberSession> updateProfile(
    MemberSession session,
    Map<MemberProfileField, Object?> changes,
  ) async {
    final response = await apiClient.patchJsonMapWithBearer(
      '/member/profile',
      memberProfileChangesRequest(changes),
      session.accessToken,
    );
    return MemberSession(
      accessToken: session.accessToken,
      member: _responseParser.memberFromEnvelope(response),
    );
  }

  /// Stores [session], a response's, while this device still stores its
  /// token (see [MemberSessionStorage.saveIfStored]); returns whether it did.
  /// A sign-out while the response was awaited keeps the member signed out.
  Future<bool> saveSessionIfStored(MemberSession session) =>
      _storage.saveIfStored(session);
}
