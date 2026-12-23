import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_member.dart';
import '../../../core/identity/member_session_repository.dart';
import '../../../core/platform/external_link_service.dart';
import '../data/giving_repository.dart';
import '../domain/giving_record.dart';

final givingCheckoutActionsProvider = Provider<GivingCheckoutActions>(
  (ref) => GivingCheckoutActions(ref),
);

/// Starts a donation through the backend-created Stripe Checkout session.
///
/// The App never treats opening Checkout as a completed gift: the giving
/// overview is refreshed so history reflects whatever the webhook confirms.
class GivingCheckoutActions {
  const GivingCheckoutActions(this._ref);

  final Ref _ref;

  /// Returns `false` when the Checkout page could not be opened. Throws
  /// [MemberSignInRequired] when nobody is signed in.
  Future<bool> startCheckout({
    required GivingFund fund,
    required int amountCents,
  }) async {
    // The donor name and email go with the gift, so this reads the session
    // owner, which has the latest profile; `currentMemberProvider` keeps the
    // profile from sign-in. Awaiting it waits for session restore.
    final session = await _ref.read(memberSessionProvider.future);
    if (session == null) {
      throw const MemberSignInRequired();
    }
    final checkout = await _ref
        .read(givingRepositoryProvider)
        .createCheckoutSession(
          session: session,
          amountCents: amountCents,
          category: fund.code,
          fundId: fund.id,
        );
    final opened = await _ref
        .read(externalLinkServiceProvider)
        .openExternalUrl(checkout.checkoutUrl);
    if (opened) {
      _ref.invalidate(memberGivingOverviewProvider);
    }
    return opened;
  }
}
