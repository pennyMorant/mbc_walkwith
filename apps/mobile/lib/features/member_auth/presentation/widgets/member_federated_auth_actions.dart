import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/api/api_error.dart';
import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_button.dart';
import '../../application/member_federated_auth_coordinator.dart';
import '../../data/member_federated_auth_service.dart';
import '../../domain/member_federated_sign_in.dart';
import '../member_auth_error_message.dart';
import 'member_auth_inline_error.dart';

class MemberFederatedAuthActions extends ConsumerStatefulWidget {
  const MemberFederatedAuthActions({super.key, required this.onSignedIn});

  final VoidCallback onSignedIn;

  @override
  ConsumerState<MemberFederatedAuthActions> createState() =>
      _MemberFederatedAuthActionsState();
}

class _MemberFederatedAuthActionsState
    extends ConsumerState<MemberFederatedAuthActions> {
  MemberFederatedProvider? _loadingProvider;
  String? _error;

  @override
  Widget build(BuildContext context) {
    final federatedAuth = ref.watch(memberFederatedAuthServiceProvider);
    if (!federatedAuth.isAvailable) {
      return const SizedBox.shrink();
    }
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            const Expanded(child: Divider()),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 12),
              child: Text(
                l10n.memberAuthAlternative,
                style: theme.textTheme.bodySmall?.copyWith(
                  color: colorScheme.onSurfaceVariant,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
            const Expanded(child: Divider()),
          ],
        ),
        const SizedBox(height: 14),
        LayoutBuilder(
          builder: (context, constraints) {
            final textScale = MediaQuery.textScalerOf(context).scale(1);
            final stack = constraints.maxWidth < 300 || textScale > 1.2;
            final googleButton = _FederatedButton(
              label: l10n.memberContinueWithGoogle,
              icon: Icons.g_mobiledata_rounded,
              loading: _loadingProvider == MemberFederatedProvider.google,
              enabled: _loadingProvider == null,
              onPressed: () => _authenticate(MemberFederatedProvider.google),
            );
            final appleButton = _FederatedButton(
              label: l10n.memberContinueWithApple,
              icon: Icons.apple,
              loading: _loadingProvider == MemberFederatedProvider.apple,
              enabled: _loadingProvider == null,
              onPressed: () => _authenticate(MemberFederatedProvider.apple),
            );

            if (stack) {
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  googleButton,
                  const SizedBox(height: 10),
                  appleButton,
                ],
              );
            }
            return Row(
              children: [
                Expanded(child: googleButton),
                const SizedBox(width: 10),
                Expanded(child: appleButton),
              ],
            );
          },
        ),
        if (_error != null) ...[
          const SizedBox(height: 10),
          MemberAuthInlineError(message: _error!),
        ],
      ],
    );
  }

  Future<void> _authenticate(MemberFederatedProvider provider) async {
    setState(() {
      _loadingProvider = provider;
      _error = null;
    });
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      final result = await ref
          .read(memberFederatedAuthCoordinatorProvider)
          .signIn(provider);
      if (!mounted) return;
      if (result.session != null) {
        widget.onSignedIn();
      } else {
        setState(() {
          _error = AppLocalizations.of(context)!
              .memberRegistrationPendingApproval;
        });
      }
    } on MemberFederatedAuthCanceled {
      // Closing a provider sheet is an intentional no-op.
    } catch (error, stack) {
      // Includes Google or Firebase rejecting the App's configuration.
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'signing in with Google or Apple',
      );
      if (!mounted) return;
      setState(() => _error = _messageFor(error));
    } finally {
      if (mounted) setState(() => _loadingProvider = null);
    }
  }

  String _messageFor(Object error) {
    final l10n = AppLocalizations.of(context)!;
    if (error is MemberFederatedAuthException &&
        error.code == 'firebase_not_configured') {
      return l10n.memberFederatedSetupUnavailable;
    }
    if (error is ApiError &&
        error.hasCode(const {'member_firebase_auth_unavailable'})) {
      return l10n.memberFederatedSetupUnavailable;
    }
    if (error is ApiError &&
        error.hasCode(const {'member_registration_closed'})) {
      return l10n.memberRegistrationClosed;
    }
    // As the email sign-in does: the backend's message for an identity
    // conflict, an inactive account, a rate limit or a rejected token, and
    // "please try again" only for failures without one.
    return memberAuthErrorMessage(
      error,
      fallback: l10n.memberFederatedSignInFailed,
    );
  }
}

class _FederatedButton extends StatelessWidget {
  const _FederatedButton({
    required this.label,
    required this.icon,
    required this.loading,
    required this.enabled,
    required this.onPressed,
  });

  final String label;
  final IconData icon;
  final bool loading;
  final bool enabled;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return AppButton(
      label: label,
      icon: icon,
      variant: AppButtonVariant.tonal,
      shape: AppButtonShape.stadium,
      minHeight: 48,
      loading: loading,
      expanded: true,
      onPressed: enabled ? onPressed : null,
    );
  }
}
