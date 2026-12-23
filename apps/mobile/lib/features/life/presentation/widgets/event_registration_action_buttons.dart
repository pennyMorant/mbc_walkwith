import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_button.dart';
import 'event_registration_pending_action.dart';

/// The register, change, cancel and check-in buttons. Whether each is
/// available is decided by the `LifePost` registration rules and passed in.
class EventRegistrationActionButtons extends StatelessWidget {
  const EventRegistrationActionButtons({
    super.key,
    required this.isSignedIn,
    required this.isRegistered,
    required this.pendingAction,
    required this.canRegister,
    required this.canUpdate,
    required this.canCancel,
    required this.canCheckIn,
    required this.onSignIn,
    required this.onRegister,
    required this.onUpdate,
    required this.onCancel,
    required this.onCheckIn,
  });

  final bool isSignedIn;
  final bool isRegistered;
  final EventRegistrationPendingAction? pendingAction;
  final bool canRegister;
  final bool canUpdate;
  final bool canCancel;
  final bool canCheckIn;
  final VoidCallback onSignIn;
  final VoidCallback? onRegister;
  final VoidCallback? onUpdate;
  final VoidCallback? onCancel;
  final VoidCallback? onCheckIn;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final isSubmitting = pendingAction != null;
    if (!isSignedIn) {
      return _ResponsiveRegistrationActions(
        children: [
          AppButton(
            label: l10n.memberSignInAction,
            icon: Icons.login,
            variant: AppButtonVariant.filled,
            onPressed: onSignIn,
          ),
        ],
      );
    }
    if (!isRegistered) {
      return _ResponsiveRegistrationActions(
        children: [
          AppButton(
            label: l10n.eventRegistrationRegisterAction,
            icon: Icons.how_to_reg_outlined,
            variant: AppButtonVariant.filled,
            loading: pendingAction == EventRegistrationPendingAction.register,
            onPressed: isSubmitting || !canRegister ? null : onRegister,
          ),
        ],
      );
    }
    return _ResponsiveRegistrationActions(
      children: [
        if (canCheckIn)
          AppButton(
            label: l10n.eventCheckInScanAction,
            icon: Icons.qr_code_scanner_outlined,
            variant: AppButtonVariant.filled,
            onPressed: isSubmitting ? null : onCheckIn,
          ),
        AppButton(
          label: l10n.eventRegistrationUpdateAction,
          icon: Icons.save_outlined,
          variant: AppButtonVariant.filled,
          loading: pendingAction == EventRegistrationPendingAction.update,
          onPressed: isSubmitting || !canUpdate ? null : onUpdate,
        ),
        AppButton(
          label: l10n.eventRegistrationCancelAction,
          icon: Icons.event_busy_outlined,
          variant: AppButtonVariant.tonal,
          loading: pendingAction == EventRegistrationPendingAction.cancel,
          onPressed: isSubmitting || !canCancel ? null : onCancel,
        ),
      ],
    );
  }
}

class _ResponsiveRegistrationActions extends StatelessWidget {
  const _ResponsiveRegistrationActions({required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        if (constraints.maxWidth < 360) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              for (var index = 0; index < children.length; index++) ...[
                if (index > 0) const SizedBox(height: 8),
                children[index],
              ],
            ],
          );
        }

        return Wrap(spacing: 8, runSpacing: 8, children: children);
      },
    );
  }
}
