import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/local_account_key.dart';
import 'giving_statement_actions.dart';

/// Deletes the annual statement PDFs on the device whenever the App's account
/// changes, however the member's session ended: sign-out, a token the backend
/// rejected, a password reset or another member signing in. It also does so
/// when the App starts as a guest, in case it closed before the files were
/// gone. `WalkWithApp` listens to it so it stays active.
final givingStatementCleanupProvider = Provider<void>((ref) {
  ref.listen<AsyncValue<String>>(localAccountKeyProvider, (previous, next) {
    // While the next account loads, `next` still holds the previous key.
    final account = settledAccountKey(next);
    if (account == null) {
      return;
    }
    final before = previous?.value;
    if (before == null
        ? account == localAccountKeyFor(null)
        : account != before) {
      unawaited(
        ref.read(givingStatementActionsProvider).deleteDeviceStatementFiles(),
      );
    }
  }, fireImmediately: true);
});
