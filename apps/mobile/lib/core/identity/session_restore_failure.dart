import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show ProviderException;

import 'member_session_notifier.dart';

/// Whether [error] is the failed member session restore, rethrown by a
/// provider that waits on the session (`currentIdentityProvider`,
/// `currentMemberProvider`, `localAccountKeyProvider`).
///
/// Riverpod rethrows a dependency's failure as a [ProviderException] whose
/// [ProviderException.exception] is the error that dependency threw, one
/// wrapper per provider it passes through. It is the restore failure when
/// the innermost error is the one the session holds; while the App restores
/// again, the session keeps that error until the new restore answers.
///
/// `MemberSessionNotifier` reports a failed restore itself, so code that
/// reports its own failures skips this one instead of reporting it again.
bool isFailedSessionRestore(Ref ref, Object error) {
  if (error is! ProviderException) {
    return false;
  }
  final session = ref.read(memberSessionProvider);
  if (!session.hasError) {
    return false;
  }
  Object cause = error;
  while (cause is ProviderException) {
    cause = cause.exception;
  }
  return identical(cause, session.error);
}
