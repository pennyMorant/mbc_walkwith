import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/giving_repository.dart';
import '../domain/giving_record.dart';

/// Waits between reads of the giving overview after a finished Checkout:
/// the gift is read again 5, 15 and 30 seconds after the member returns.
const givingConfirmationPollGaps = [
  Duration(seconds: 5),
  Duration(seconds: 10),
  Duration(seconds: 15),
];

final givingConfirmationPollingProvider =
    NotifierProvider<GivingConfirmationPolling, String?>(
      GivingConfirmationPolling.new,
    );

/// Refreshes the giving overview until the backend confirms the gift the
/// member just gave. The state is the transaction it waits for, or null.
///
/// A finished Checkout only means the hosted flow ended; the webhook
/// confirms the gift. Polling is keyed by the transaction the Checkout
/// session was created for, stops once that gift is no longer pending, the
/// member signed out, or the bounded reads ran out, and does not depend on
/// a page staying open.
class GivingConfirmationPolling extends Notifier<String?> {
  Timer? _timer;
  String? _openedTransactionId;
  int _run = 0;

  @override
  String? build() {
    ref.onDispose(_stop);
    return null;
  }

  /// Checkout opened for [transactionId]; the member has not returned yet.
  void checkoutOpened(String transactionId) {
    _stop();
    state = null;
    _openedTransactionId = transactionId;
  }

  /// The member came back from Checkout. The overview is refreshed at once;
  /// a finished Checkout is then polled for confirmation.
  void checkoutReturned({required bool finished}) {
    _stop();
    final transactionId = _openedTransactionId;
    _openedTransactionId = null;
    ref.invalidate(memberGivingOverviewProvider);
    // Without a transaction (the App restarted while Checkout was open) it
    // waits until no gift is pending.
    state = finished ? transactionId : null;
    if (finished) {
      _schedule(_run, transactionId, 0);
    }
  }

  void _schedule(int run, String? transactionId, int attempt) {
    _timer = Timer(givingConfirmationPollGaps[attempt], () {
      unawaited(_poll(run, transactionId, attempt));
    });
  }

  Future<void> _poll(int run, String? transactionId, int attempt) async {
    ref.invalidate(memberGivingOverviewProvider);
    GivingOverview? overview;
    var loaded = false;
    try {
      overview = await ref.read(memberGivingOverviewProvider.future);
      loaded = true;
    } catch (_) {
      // The giving page shows the overview's failure; a later read retries.
    }
    if (run != _run) {
      return;
    }
    final settled =
        loaded && (overview == null || !_stillPending(overview, transactionId));
    if (settled || attempt + 1 >= givingConfirmationPollGaps.length) {
      _stop();
      state = null;
      return;
    }
    _schedule(run, transactionId, attempt + 1);
  }

  void _stop() {
    _run += 1;
    _timer?.cancel();
    _timer = null;
  }
}

/// Whether the gift is still waiting for confirmation: the given
/// transaction is missing or pending, or, without one, any gift is pending.
bool _stillPending(GivingOverview overview, String? transactionId) {
  final pending = overview.transactions.where(
    (transaction) => transaction.status == GivingTransactionStatus.pending,
  );
  if (transactionId == null) {
    return pending.isNotEmpty;
  }
  final gift = overview.transactions.where(
    (transaction) => transaction.id == transactionId,
  );
  return gift.isEmpty || gift.first.status == GivingTransactionStatus.pending;
}
