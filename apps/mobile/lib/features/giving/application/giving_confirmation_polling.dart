import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_member.dart';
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
/// session was created for and the member who gave it. It stops once that
/// gift is no longer pending, the member is no longer the one signed in
/// (sign-out or a switch to another account), or the bounded reads ran out,
/// and does not depend on a page staying open.
class GivingConfirmationPolling extends Notifier<String?> {
  Timer? _timer;
  _Gift? _opened;
  int _run = 0;

  @override
  String? build() {
    ref.onDispose(_stop);
    return null;
  }

  /// Checkout opened for [transactionId], a gift of [memberId]; the member
  /// has not returned yet.
  void checkoutOpened(String transactionId, {required String memberId}) {
    _stop();
    state = null;
    _opened = _Gift(transactionId: transactionId, memberId: memberId);
  }

  /// The member came back from Checkout. The overview is refreshed at once;
  /// a finished Checkout is then polled for confirmation.
  void checkoutReturned({required bool finished}) {
    _stop();
    // Without an opened gift (the App restarted while Checkout was open) it
    // waits until no gift of the member signed in at the first read is
    // pending.
    final gift = _opened ?? _Gift();
    _opened = null;
    ref.invalidate(memberGivingOverviewProvider);
    state = finished ? gift.transactionId : null;
    if (finished) {
      _schedule(_run, gift, 0);
    }
  }

  void _schedule(int run, _Gift gift, int attempt) {
    _timer = Timer(givingConfirmationPollGaps[attempt], () {
      unawaited(_poll(run, gift, attempt));
    });
  }

  Future<void> _poll(int run, _Gift gift, int attempt) async {
    var done = false;
    try {
      done = await _done(gift);
    } catch (_) {
      // The giving page shows the overview's failure; a later read retries.
    }
    if (run != _run) {
      return;
    }
    if (done || attempt + 1 >= givingConfirmationPollGaps.length) {
      _stop();
      state = null;
      return;
    }
    _schedule(run, gift, attempt + 1);
  }

  /// Whether there is nothing left to wait for: the member who gave [gift]
  /// is no longer signed in, so another account's overview is never read
  /// for it, or the backend confirmed it.
  Future<bool> _done(_Gift gift) async {
    final session = await ref.read(currentMemberProvider.future);
    final memberId = gift.memberId ??= session?.member.id;
    if (session == null || session.member.id != memberId) {
      return true;
    }
    ref.invalidate(memberGivingOverviewProvider);
    final overview = await ref.read(memberGivingOverviewProvider.future);
    return overview == null || !_stillPending(overview, gift.transactionId);
  }

  void _stop() {
    _run += 1;
    _timer?.cancel();
    _timer = null;
  }
}

/// The gift polling waits for: [transactionId], or any pending gift without
/// one, of [memberId], or of the member signed in at the first read when
/// that is not known.
class _Gift {
  _Gift({this.transactionId, this.memberId});

  final String? transactionId;
  String? memberId;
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
