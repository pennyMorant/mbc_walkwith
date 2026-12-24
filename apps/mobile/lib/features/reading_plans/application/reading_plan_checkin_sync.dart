import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/session_restore_failure.dart';
import 'reading_plan_actions.dart';

/// Sends queued reading plan check-ins when the App starts, when a different
/// person signs in or out, and when the App returns to the foreground.
/// Check-ins the server rejects for good leave a notice for the reading
/// plans page to show, since no screen may be open here.
final readingPlanCheckinSyncProvider = Provider<ReadingPlanCheckinSync>((ref) {
  final sync = ref.watch(readingPlanCheckinSenderProvider);
  // Once per settled account: a reload still holds the previous key, and
  // sending then as well would flush the new account's queue twice.
  ref.listen<AsyncValue<String>>(localAccountKeyProvider, (_, next) {
    if (settledAccountKey(next) != null) {
      unawaited(sync.sendQueued());
    }
  }, fireImmediately: true);
  return sync;
});

/// Sends queued check-ins only when asked, as the reading plans page does on
/// open and refresh. Unlike [readingPlanCheckinSyncProvider], reading it does
/// not start a send of its own.
final readingPlanCheckinSenderProvider = Provider<ReadingPlanCheckinSync>(
  ReadingPlanCheckinSync.new,
);

class ReadingPlanCheckinSync {
  const ReadingPlanCheckinSync(this._ref);

  final Ref _ref;

  Future<void> sendQueued() async {
    final errorReporter = _ref.read(appErrorReporterProvider);
    try {
      await _ref.read(readingPlanActionsProvider).flushPendingCheckins();
    } catch (error, stack) {
      // The queue already keeps each check-in whose request fails. What gets
      // here is the identity or local storage failing: the check-ins stay
      // queued for the next attempt, and the failure is reported. A failed
      // session restore is the session owner's to report, and every return
      // to the foreground would report it again.
      if (_ref.mounted && isFailedSessionRestore(_ref, error)) {
        return;
      }
      errorReporter.report(
        error,
        stack,
        context: 'sending queued reading plan check-ins',
      );
    }
  }
}
