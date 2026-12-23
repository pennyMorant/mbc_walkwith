import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/current_member.dart';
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
  /// [MemberSignInRequired] when nobody is signed in. An unexpected failure
  /// is reported, naming only the step (no amount, fund or donor), and
  /// rethrown for the screen to show.
  Future<bool> startCheckout({
    required GivingFund fund,
    required int amountCents,
  }) async {
    final errorReporter = _ref.read(appErrorReporterProvider);
    try {
      return await _startCheckout(fund: fund, amountCents: amountCents);
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'starting giving checkout',
      );
      rethrow;
    }
  }

  Future<bool> _startCheckout({
    required GivingFund fund,
    required int amountCents,
  }) async {
    // The backend takes the donor's name and email from the signed-in
    // member's canonical profile; the request carries only credentials.
    final session = await requireCurrentMember(_ref);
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
