import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../diagnostics/app_error_reporter.dart';
import '../diagnostics/unexpected_error_reporting.dart';
import 'member_app_locale.dart';
import 'member_session_repository.dart';

/// The signed-in member session for the whole App, or `null` for guests.
///
/// Every change to the session goes through [MemberSessionNotifier], so
/// member-scoped providers that watch this provider rebuild exactly once per
/// sign-in, profile update, sign-out, or server-side session expiry.
///
/// A failed restore is not retried by Riverpod: while it retries, the session
/// reads as loading, so every screen would spin instead of showing the
/// restore error and its retry. The App restores again when it resumes and
/// from every retry button.
final memberSessionProvider =
    AsyncNotifierProvider<MemberSessionNotifier, MemberSession?>(
      MemberSessionNotifier.new,
      retry: (_, _) => null,
    );

class MemberSessionNotifier extends AsyncNotifier<MemberSession?> {
  MemberSessionRepository get _repository =>
      ref.read(memberSessionRepositoryProvider);

  @override
  FutureOr<MemberSession?> build() async {
    // `ref` is the element's current one: after the await below a newer
    // build may own it, so the background check keeps this build's.
    final buildRef = ref;
    final rejectedTokens = ref
        .watch(apiClientProvider)
        .rejectedAccessTokens
        .listen((token) => unawaited(expireRejectedSession(token)));
    ref.onDispose(rejectedTokens.cancel);
    final repository = ref.watch(memberSessionRepositoryProvider);
    final ({MemberSession? session, bool verified}) restored;
    try {
      restored = await repository.restoreSession();
    } catch (error, stack) {
      // A failed restore is an error, never a guest: running as a guest would
      // register this device and save local data for the guest while the
      // member's session is still stored. The App restores again when it
      // resumes, and screens retry it through retryAfterSessionError.
      buildRef
          .read(appErrorReporterProvider)
          .reportUnlessExpected(
            error,
            stack,
            context: 'restoring the stored member session',
          );
      rethrow;
    }
    final session = restored.session;
    if (session != null && !restored.verified) {
      unawaited(_verifyRestored(buildRef, repository, session));
    }
    return session;
  }

  /// Startup shows the cached session without waiting for the network. This
  /// confirms it with the backend afterwards, and adopts the canonical
  /// profile or the backend's sign-out.
  Future<void> _verifyRestored(
    Ref buildRef,
    MemberSessionRepository repository,
    MemberSession cached,
  ) async {
    final errorReporter = ref.read(appErrorReporterProvider);
    final MemberSession? verified;
    try {
      verified = await repository.verifySession(
        cached.accessToken,
        cached: cached,
      );
      // Let the restored session land in state before it is replaced.
      await future;
    } catch (error, stack) {
      // verifySession already keeps the cached session when the backend
      // cannot be reached and signs out when the backend ended it. What gets
      // here is a malformed response or a failed secure storage write: keep
      // the cached session and report it.
      errorReporter.report(
        error,
        stack,
        context: 'verifying the restored member session',
      );
      return;
    }
    if (!buildRef.mounted ||
        identical(verified, cached) ||
        state.value?.accessToken != cached.accessToken) {
      return;
    }
    state = AsyncData(verified);
  }

  Future<MemberSession> login({
    required String email,
    required String password,
  }) async {
    final session = await _repository.login(email: email, password: password);
    _adopt(session);
    return session;
  }

  Future<MemberRegistrationResult> register({
    required String email,
    required String password,
  }) async {
    final result = await _repository.register(email: email, password: password);
    _adoptIssued(result);
    return result;
  }

  Future<MemberRegistrationResult> verifyCode({
    required String challengeId,
    required String code,
    String? displayName,
  }) async {
    final result = await _repository.verifyCode(
      challengeId: challengeId,
      code: code,
      displayName: displayName,
    );
    _adoptIssued(result);
    return result;
  }

  Future<MemberRegistrationResult> signInWithFirebase({
    required String idToken,
  }) async {
    final result = await _repository.signInWithFirebase(idToken: idToken);
    _adoptIssued(result);
    return result;
  }

  Future<MemberCodeRequestResult> requestPasswordReset({
    required String email,
  }) {
    return _repository.requestPasswordReset(email: email);
  }

  /// Sets a new password and signs this device out: the backend revokes every
  /// earlier session for the member when the reset is confirmed.
  Future<void> confirmPasswordReset({
    required String challengeId,
    required String code,
    required String password,
  }) async {
    await _repository.confirmPasswordReset(
      challengeId: challengeId,
      code: code,
      password: password,
    );
    await _clearStoredSession(
      _repository.clearLocalSession,
      context: 'clearing the member session after a password reset',
    );
    state = const AsyncData(null);
  }

  Future<MemberSession> updateProfile(
    MemberSession session, {
    required String displayName,
    String? phone,
    String? address,
    int? faithStartYear,
    int? baptizedYear,
    String? joinedChurchAt,
    String? emergencyContactName,
    String? emergencyContactPhone,
  }) async {
    final updated = await _repository.updateProfile(
      session,
      displayName: displayName,
      phone: phone,
      address: address,
      faithStartYear: faithStartYear,
      baptizedYear: baptizedYear,
      joinedChurchAt: joinedChurchAt,
      emergencyContactName: emergencyContactName,
      emergencyContactPhone: emergencyContactPhone,
    );
    if (state.value?.accessToken == session.accessToken) {
      _adopt(updated);
    }
    return updated;
  }

  /// Ends the current session on the backend and on this device.
  Future<void> signOut() async {
    final session = state.value;
    if (session != null) {
      await _clearStoredSession(
        () => _repository.logout(session),
        context: 'clearing the stored member session on sign-out',
      );
    }
    state = const AsyncData(null);
  }

  /// Signs out locally when the backend rejected the current access token.
  ///
  /// A token from an earlier session is ignored, so a late failure from a
  /// previous account cannot sign out a member who has since signed in.
  Future<void> expireRejectedSession(String accessToken) async {
    if (state.value?.accessToken != accessToken) {
      return;
    }
    await _clearStoredSession(
      _repository.clearLocalSession,
      context: 'clearing a rejected member session',
    );
    if (state.value?.accessToken == accessToken) {
      state = const AsyncData(null);
    }
  }

  /// Runs [clear], which removes the stored session, before this device
  /// signs out. A storage failure is reported and the sign-out goes on: the
  /// stored token was revoked or rejected, so it fails its next restore,
  /// which then clears it.
  Future<void> _clearStoredSession(
    Future<void> Function() clear, {
    required String context,
  }) async {
    final reporter = ref.read(appErrorReporterProvider);
    try {
      await clear();
    } catch (error, stack) {
      reporter.reportUnlessExpected(error, stack, context: context);
    }
  }

  void _adoptIssued(MemberRegistrationResult result) {
    if (result.session case final session?) {
      _adopt(session);
    }
  }

  /// Saves [appLocale] as the member's language (`MemberAppLocaleSync`).
  Future<void> updateAppLocale(MemberSession session, String appLocale) async {
    final updated = await _repository.updateAppLocale(session, appLocale);
    if (state.value?.accessToken == session.accessToken) {
      _adopt(updated);
    }
  }

  void _adopt(MemberSession session) {
    state = AsyncData(session);
  }
}
