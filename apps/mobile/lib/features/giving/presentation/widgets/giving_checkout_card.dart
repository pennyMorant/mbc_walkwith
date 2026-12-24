import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/session_retry.dart';
import '../../../../shared/widgets/app_button.dart';
import '../../../../shared/widgets/filled_text_field.dart';
import '../../application/giving_checkout_actions.dart';
import '../../application/giving_providers.dart';
import '../../domain/giving_checkout_amount.dart';
import '../../domain/giving_record.dart';
import '../giving_error_message.dart';
import 'giving_fund_dropdown.dart';

/// Checkout for the signed-in member. The giving page shows it only to
/// members; the checkout action resolves who is giving when they tap.
class GivingCheckoutCard extends ConsumerStatefulWidget {
  const GivingCheckoutCard({super.key});

  @override
  ConsumerState<GivingCheckoutCard> createState() => _GivingCheckoutCardState();
}

class _GivingCheckoutCardState extends ConsumerState<GivingCheckoutCard> {
  final _amountController = TextEditingController(text: '50');
  String? _selectedFundId;
  bool _isLoading = false;
  String? _error;

  @override
  void dispose() {
    _amountController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    final fundsAsync = ref.watch(activeGivingFundsProvider);
    final activeFunds = fundsAsync.maybeWhen(
      data: (funds) => funds,
      orElse: () => const <GivingFund>[],
    );
    final selectedFund = _selectedFund(activeFunds);
    final canStartCheckout = !_isLoading && activeFunds.isNotEmpty;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              l10n.givingCheckoutTitle,
              style: Theme.of(context).textTheme.titleMedium
                  ?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 8),
            Text(
              l10n.givingCheckoutBody,
              style: Theme.of(context).textTheme.bodyMedium
                  ?.copyWith(color: colorScheme.onSurfaceVariant),
            ),
            const SizedBox(height: 14),
            AppFilledTextField(
              controller: _amountController,
              keyboardType: const TextInputType.numberWithOptions(
                decimal: true,
              ),
              hintText: l10n.givingAmountLabel,
              prefixText: 'USD ',
              prefixIcon: const Icon(Icons.attach_money),
            ),
            const SizedBox(height: 12),
            fundsAsync.when(
              loading: () => Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const LinearProgressIndicator(),
                  const SizedBox(height: 8),
                  Text(
                    l10n.givingFundsLoading,
                    style: Theme.of(context).textTheme.bodySmall
                        ?.copyWith(color: colorScheme.onSurfaceVariant),
                  ),
                ],
              ),
              error: (error, stackTrace) => Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    givingErrorMessage(error, fallback: l10n.givingLoadError),
                    style: Theme.of(context).textTheme.bodySmall
                        ?.copyWith(color: colorScheme.error),
                  ),
                  AppButton(
                    label: l10n.retryAction,
                    icon: Icons.refresh,
                    variant: AppButtonVariant.text,
                    minHeight: 40,
                    // The funds wait for the session, which is restored
                    // again when its restore failed.
                    onPressed: () =>
                        retryAfterSessionError(ref, activeGivingFundsProvider),
                  ),
                ],
              ),
              data: (funds) {
                if (funds.isEmpty) {
                  return Text(
                    l10n.givingFundsEmpty,
                    style: Theme.of(context).textTheme.bodySmall
                        ?.copyWith(color: colorScheme.error),
                  );
                }
                return GivingFundDropdown(
                  funds: funds,
                  selectedFundId: selectedFund?.id,
                  onChanged: _isLoading
                      ? null
                      : (fundId) {
                          setState(() {
                            _selectedFundId = fundId;
                          });
                        },
                );
              },
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(
                _error!,
                style: Theme.of(context).textTheme.bodySmall
                    ?.copyWith(color: colorScheme.error),
              ),
            ],
            const SizedBox(height: 14),
            FilledButton.icon(
              onPressed: canStartCheckout
                  ? () => _startCheckout(activeFunds)
                  : null,
              icon: _isLoading
                  ? const SizedBox.square(
                      dimension: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.lock_outline),
              label: Text(l10n.givingCheckoutAction),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _startCheckout(List<GivingFund> funds) async {
    final l10n = AppLocalizations.of(context)!;
    final fund = _selectedFund(funds);
    if (fund == null) {
      setState(() => _error = l10n.givingFundsEmpty);
      return;
    }
    final amountCents = parseGivingAmountCents(
      _amountController.text,
      localeTag: Localizations.localeOf(context).toLanguageTag(),
    );
    if (amountCents == null) {
      setState(() => _error = l10n.givingAmountError);
      return;
    }

    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      // The action reports unexpected failures.
      final opened = await ref
          .read(givingCheckoutActionsProvider)
          .startCheckout(fund: fund, amountCents: amountCents);
      if (!opened && mounted) {
        setState(() => _error = l10n.givingCheckoutOpenError);
      }
    } catch (error) {
      if (mounted) {
        setState(
          () => _error = givingErrorMessage(
            error,
            fallback: l10n.givingActionError,
            featureDisabled: l10n.featureTurnedOffError,
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  GivingFund? _selectedFund(List<GivingFund> funds) {
    if (funds.isEmpty) {
      return null;
    }
    for (final fund in funds) {
      if (fund.id == _selectedFundId) {
        return fund;
      }
    }
    return funds.first;
  }
}
