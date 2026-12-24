import 'dart:async';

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
  /// An error is reported once to each reporter: the same object reaching
  /// several catches, or a catch and a failing provider, is one failure. A
  /// `const` error is the same object at every throw, so the App's reporter
  /// reports it once per run; a new reporter (a test's) starts over.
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
    if (!_markReported(this, cause)) {
      return;
    }
    report(cause, causeStack, context: context);
  }

  /// Lets [work] run without awaiting it. Nothing waits for it, so its
  /// failure is reported here ([reportUnlessExpected], as [context]) instead
  /// of escaping as an uncaught async error.
  void reportFailureOf(Future<void> work, {required String context}) {
    unawaited(
      work.catchError(
        (Object error, StackTrace stack) =>
            reportUnlessExpected(error, stack, context: context),
      ),
    );
  }

  /// [reportUnlessExpected] for a failed form submit, which also reports
  /// the backend's `validation_failed`: its request schema refused what the
  /// form's own checks let through, so the App and the contract disagree.
  /// The report is a [RequestSchemaRejection], never the [ApiError] and its
  /// details, which can repeat what the member typed.
  void reportFormSubmitFailure(
    Object error,
    StackTrace stack, {
    required String context,
  }) {
    if (error is ApiError && error.isRequestSchemaRejection) {
      if (_markReported(this, error)) {
        report(RequestSchemaRejection.from(error), stack, context: context);
      }
      return;
    }
    reportUnlessExpected(error, stack, context: context);
  }
}

/// The backend's request schema refused a form: only the code, the request
/// id and the paths of the refused fields. The schema's messages and the
/// form's values stay out (a zod message can quote the value it refused).
class RequestSchemaRejection implements Exception {
  RequestSchemaRejection.from(ApiError error)
    : requestId = error.requestId ?? _string(error.evidence['requestId']),
      fields = _fieldPaths(error.details['fieldErrors']),
      formErrorCount = switch (error.details['formErrors']) {
        final List<Object?> errors => errors.length,
        _ => 0,
      };

  static const code = ApiError.validationFailedCode;

  final String? requestId;

  /// The refused fields' names, as the backend's `error.flatten()` keys
  /// them; a key that is not a plain field name is left out.
  final List<String> fields;

  /// Refusals of the request as a whole, counted, not quoted.
  final int formErrorCount;

  @override
  String toString() =>
      'RequestSchemaRejection: $code requestId=${requestId ?? '-'} '
      'fields=[${fields.join(', ')}] formErrors=$formErrorCount';
}

String? _string(Object? value) => value is String ? value : null;

List<String> _fieldPaths(Object? fieldErrors) {
  if (fieldErrors is! Map) {
    return const [];
  }
  return [
    for (final key in fieldErrors.keys)
      if (key is String && _fieldName.hasMatch(key)) key,
  ].take(20).toList(growable: false);
}

final _fieldName = RegExp(r'^[A-Za-z_][A-Za-z0-9_]{0,63}$');

/// The errors each reporter has reported, keyed by the reporter so one
/// reporter's errors never silence another's.
final _reportedBy = Expando<Expando<bool>>('errors a reporter reported');

/// Marks [error] as reported to [reporter]; false when it already was. Values
/// an [Expando] cannot hold (strings, numbers) are always reported.
bool _markReported(AppErrorReporter reporter, Object error) {
  final reported = _reportedBy[reporter] ??= Expando<bool>('reported error');
  try {
    if (reported[error] ?? false) {
      return false;
    }
    reported[error] = true;
  } on ArgumentError {
    // Not trackable: report it each time.
  }
  return true;
}
