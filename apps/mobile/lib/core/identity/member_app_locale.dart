import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../diagnostics/app_error_reporter.dart';
import '../diagnostics/unexpected_error_reporting.dart';
import '../localization/app_content_locale.dart';
import 'member_debug_session.dart';
import 'member_session_repository.dart';
import 'stored_member_session.dart';

/// The content locale the signed-in member's `appLocale` should hold: the
/// language the App shows. Tests override it.
final memberContentLocaleProvider = Provider<String Function()>(
  (ref) => currentAppContentLocale,
);

/// Keeps the signed-in member's `appLocale` on the backend in the language
/// the App shows. The backend writes a member's notification inbox in it
/// when no device of theirs is registered for push, and every member starts
/// with `en`.
///
/// It saves when a member's session settles and when the App's language
/// changes (`WalkWithApp`); `WalkWithApp` listens to it so it stays active.
final memberAppLocaleSyncProvider = Provider<MemberAppLocaleSync>((ref) {
  final sync = MemberAppLocaleSync(ref);
  ref.listen<AsyncValue<MemberSession?>>(memberSessionProvider, (_, next) {
    if (next.hasValue && !next.isLoading) {
      unawaited(sync.save());
    }
  }, fireImmediately: true);
  return sync;
});

class MemberAppLocaleSync {
  MemberAppLocaleSync(this._ref);

  final Ref _ref;

  /// The session token and locale saved or being saved: each is saved once,
  /// so a backend that answers with another locale is not asked again on
  /// every session change.
  (String, String)? _saved;

  /// Saves the App's language as the signed-in member's, when it differs.
  Future<void> save() async {
    final reporter = _ref.read(appErrorReporterProvider);
    final session = _ref.read(memberSessionProvider).value;
    final locale = _ref.read(memberContentLocaleProvider)();
    if (session == null ||
        session.member.appLocale == locale ||
        _saved == (session.accessToken, locale) ||
        // The debug bypass member is a fixed local profile.
        isDebugMemberSession(session, _ref.read(apiClientProvider).config)) {
      return;
    }
    final saving = (session.accessToken, locale);
    _saved = saving;
    try {
      await _ref
          .read(memberSessionProvider.notifier)
          .updateAppLocale(session, locale);
    } catch (error, stack) {
      // Not saved: the next session or language change tries again.
      if (_saved == saving) {
        _saved = null;
      }
      reporter.reportUnlessExpected(
        error,
        stack,
        context: 'saving the member app locale',
      );
    }
  }
}

extension MemberAppLocaleUpdate on MemberSessionRepository {
  /// Saves [appLocale] as [session]'s member language and returns the
  /// session with the backend's profile. A response that answers after a
  /// sign-out does not store its session again.
  Future<MemberSession> updateAppLocale(
    MemberSession session,
    String appLocale,
  ) async {
    final response = await apiClient.patchJsonMapWithBearer('/member/profile', {
      'appLocale': appLocale,
    }, session.accessToken);
    final data = response['data'] as Map<String, Object?>? ?? const {};
    final updated = MemberSession(
      accessToken: session.accessToken,
      member: MemberProfile.fromJson(data['member'] as Map<String, Object?>),
    );
    await sessionStore.saveMemberSessionIfStored(updated);
    return updated;
  }
}
