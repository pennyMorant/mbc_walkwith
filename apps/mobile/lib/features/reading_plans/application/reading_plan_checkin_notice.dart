import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/local_account_key.dart';

/// Accounts whose queued check-ins the server rejected for good and who have
/// not been told yet.
///
/// Check-ins are often sent with no screen open (App start, sign-in, return
/// to the foreground), so each account's notice waits here for the rest of
/// the App session until the reading plans page shows it.
final readingPlanCheckinRejectionsProvider =
    NotifierProvider<ReadingPlanCheckinRejections, Set<String>>(
      ReadingPlanCheckinRejections.new,
    );

/// Whether the person using the App now has rejected check-ins to be told
/// about. False while the account is still loading.
final readingPlanCheckinRejectionNoticeProvider = Provider<bool>((ref) {
  final accountKey = settledAccountKey(ref.watch(localAccountKeyProvider));
  return accountKey != null &&
      ref.watch(readingPlanCheckinRejectionsProvider).contains(accountKey);
});

class ReadingPlanCheckinRejections extends Notifier<Set<String>> {
  @override
  Set<String> build() => const <String>{};

  void report(String accountKey) {
    if (!state.contains(accountKey)) {
      state = {...state, accountKey};
    }
  }

  /// Clears the notice of the person using the App now and returns whether
  /// there was one, so each rejection is told once.
  bool takeCurrent() {
    final accountKey = settledAccountKey(ref.read(localAccountKeyProvider));
    if (accountKey == null || !state.contains(accountKey)) {
      return false;
    }
    state = {...state}..remove(accountKey);
    return true;
  }
}
