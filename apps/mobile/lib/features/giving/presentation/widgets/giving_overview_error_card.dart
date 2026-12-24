import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/identity/current_member.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/session_retry.dart';
import '../../../../shared/widgets/app_button.dart';
import '../../../../shared/widgets/app_message_card.dart';
import '../../application/giving_providers.dart';
import '../giving_error_message.dart';

/// The giving overview could not be loaded.
///
/// The overview waits for the member session, so a failed session restore
/// shows the restore error. Retrying restores the session again when it
/// failed, then loads the overview again.
class GivingOverviewErrorCard extends ConsumerWidget {
  const GivingOverviewErrorCard({
    super.key,
    required this.error,
    required this.title,
    required this.fallback,
  });

  final Object error;
  final String title;

  /// The message for an [error] without a giving-specific one.
  final String fallback;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final restoreFailed = ref.watch(currentMemberProvider).hasError;
    return AppMessageCard(
      title: restoreFailed ? l10n.memberSessionRestoreErrorTitle : title,
      body: restoreFailed
          ? l10n.memberSessionRestoreErrorBody
          : givingErrorMessage(error, fallback: fallback),
      action: AppButton(
        label: l10n.retryAction,
        icon: Icons.refresh,
        onPressed: () =>
            retryAfterSessionError(ref, memberGivingOverviewProvider),
      ),
    );
  }
}
