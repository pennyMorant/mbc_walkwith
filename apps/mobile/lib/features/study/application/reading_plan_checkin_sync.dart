import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/local_account_key.dart';
import 'reading_plan_actions.dart';

/// Sends queued reading plan check-ins when the App starts, when a different
/// person signs in or out, and when the App returns to the foreground.
/// Check-ins the server rejects for good leave a notice for the reading
/// plans page to show, since no screen may be open here.
final readingPlanCheckinSyncProvider = Provider<ReadingPlanCheckinSync>((ref) {
  final sync = ReadingPlanCheckinSync(ref);
  // Once per settled account: a reload still holds the previous key, and
  // sending then as well would flush the new account's queue twice.
  ref.listen<AsyncValue<String>>(localAccountKeyProvider, (_, next) {
    if (settledAccountKey(next) != null) {
      unawaited(sync.sendQueued());
    }
  }, fireImmediately: true);
  return sync;
});

class ReadingPlanCheckinSync {
  const ReadingPlanCheckinSync(this._ref);

  final Ref _ref;

  Future<void> sendQueued() async {
    try {
      await _ref.read(readingPlanActionsProvider).flushPendingCheckins();
    } catch (_) {
      // Check-ins stay queued for the next attempt.
    }
  }
}
