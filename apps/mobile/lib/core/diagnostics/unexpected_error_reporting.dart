import 'package:flutter_riverpod/misc.dart' show ProviderException;

import '../api/api_error.dart';
import '../identity/current_member.dart';
import 'app_error_reporter.dart';

extension UnexpectedErrorReporting on AppErrorReporter {
  /// Reports [error] unless it is an outcome the caller already expects and
  /// shows as an ordinary failure, or it was reported already:
  ///
  /// - an [ApiError]: the backend's answer, or a request that never reached
  ///   it;
  /// - [MemberSignInRequired]: a member-only action started by a guest, for
  ///   example after signing out with the screen open.
  ///
  /// Anything else means App code, a response parser or local storage broke,
  /// so it is reported even though the caller shows the same failure message.
  ///
  /// A provider that waits on another rethrows that provider's failure inside
  /// a [ProviderException], so the error is judged by the failure it wraps:
  /// a failed session restore, which its owner already reported, reaches
  /// every screen and provider that waits on the session.
  ///
  /// An error is reported once: the same object reaching several catches, or
  /// a catch and a failing provider, is one failure. A `const` error is the
  /// same object at every throw, so it is reported once per App run.
  void reportUnlessExpected(
    Object error,
    StackTrace stack, {
    required String context,
  }) {
    var cause = error;
    var causeStack = stack;
    while (cause is ProviderException) {
      causeStack = cause.stackTrace;
      cause = cause.exception;
    }
    if (cause is ApiError || cause is MemberSignInRequired) {
      return;
    }
    if (!_markReported(cause)) {
      return;
    }
    report(cause, causeStack, context: context);
  }
}

final _reported = Expando<bool>('reported error');

/// Marks [error] as reported; false when it already was. Values an [Expando]
/// cannot hold (strings, numbers) are always reported.
bool _markReported(Object error) {
  try {
    if (_reported[error] ?? false) {
      return false;
    }
    _reported[error] = true;
  } on ArgumentError {
    // Not trackable: report it each time.
  }
  return true;
}
