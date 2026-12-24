import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/member_session_repository.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/backend_message.dart';
import '../../../shared/widgets/app_button.dart';
import '../../../shared/widgets/filled_text_field.dart';
import 'widgets/member_auth_inline_error.dart';
import 'widgets/member_auth_page_layout.dart';
import 'widgets/member_federated_auth_actions.dart';
import 'widgets/member_password_field.dart';

final _registrationEmailPattern = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

class MemberRegistrationPage extends ConsumerStatefulWidget {
  const MemberRegistrationPage({super.key});

  @override
  ConsumerState<MemberRegistrationPage> createState() =>
      _MemberRegistrationPageState();
}

class _MemberRegistrationPageState
    extends ConsumerState<MemberRegistrationPage> {
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _confirmController = TextEditingController();
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    _confirmController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return PopScope(
      canPop: !_loading,
      child: MemberAuthPageLayout(
        title: l10n.memberCreateAccountAction,
        body: l10n.memberLoginEmailBody,
        eyebrow: l10n.appTitle,
        children: [
          MemberAuthModeSwitcher(
            isSignIn: false,
            signInLabel: l10n.memberSignInAction,
            registerLabel: l10n.memberRegisterAction,
            onSelectSignIn: () {
              if (_loading) return;
              context.replaceNamed(AppRouteNames.memberLoginEmail);
            },
            onSelectRegister: () {},
          ),
          const SizedBox(height: 18),
          AutofillGroup(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                AppFilledTextField(
                  controller: _emailController,
                  enabled: !_loading,
                  autofillHints: const [AutofillHints.newUsername],
                  keyboardType: TextInputType.emailAddress,
                  textInputAction: TextInputAction.next,
                  hintText: l10n.memberEmailLabel,
                  prefixIcon: const Icon(Icons.mail_outline),
                  onChanged: (_) => _clearError(),
                ),
                const SizedBox(height: 12),
                MemberPasswordField(
                  controller: _passwordController,
                  enabled: !_loading,
                  autofillHints: const [AutofillHints.newPassword],
                  textInputAction: TextInputAction.next,
                  hintText: l10n.memberPasswordLabel,
                  onChanged: (_) => setState(() => _error = null),
                ),
                if (_passwordController.text.isNotEmpty) ...[
                  const SizedBox(height: 8),
                  _PasswordStrengthBar(password: _passwordController.text),
                ],
                const SizedBox(height: 12),
                MemberPasswordField(
                  controller: _confirmController,
                  enabled: !_loading,
                  autofillHints: const [AutofillHints.newPassword],
                  textInputAction: TextInputAction.done,
                  hintText: l10n.memberConfirmPasswordLabel,
                  prefixIcon: const Icon(Icons.lock_reset_outlined),
                  onChanged: (_) => _clearError(),
                  onSubmitted: (_) => _register(),
                ),
              ],
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 10),
            MemberAuthInlineError(message: _error!),
          ],
          const SizedBox(height: 18),
          AppButton(
            label: l10n.memberRegisterAction,
            variant: AppButtonVariant.filled,
            shape: AppButtonShape.stadium,
            minHeight: 52,
            loading: _loading,
            expanded: true,
            onPressed: _loading ? null : _register,
          ),
          const SizedBox(height: 22),
          MemberFederatedAuthActions(onSignedIn: _finishSignedIn),
        ],
      ),
    );
  }

  void _clearError() {
    if (_error != null) {
      setState(() => _error = null);
    }
  }

  Future<void> _register() async {
    final l10n = AppLocalizations.of(context)!;
    final email = _emailController.text.trim().toLowerCase();
    final password = _passwordController.text;
    if (!_registrationEmailPattern.hasMatch(email)) {
      setState(() => _error = l10n.memberInvalidEmail);
      return;
    }
    if (password.isEmpty) {
      setState(() => _error = l10n.memberPasswordLabel);
      return;
    }
    if (password != _confirmController.text) {
      setState(() => _error = l10n.memberPasswordMismatch);
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      final result = await ref
          .read(memberSessionProvider.notifier)
          .register(email: email, password: password);
      if (!mounted) return;
      if (result.session != null) {
        TextInput.finishAutofillContext();
        _finishSignedIn();
      } else if (result.codeRequest != null) {
        context.replaceNamed(
          AppRouteNames.memberEmailVerification,
          extra: result.codeRequest,
        );
      } else {
        setState(() => _error = l10n.memberRegistrationPendingApproval);
      }
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'registering a member account',
      );
      if (mounted) {
        setState(
          () => _error = backendMessageOr(
            error,
            fallback: l10n.memberAuthRequestError,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _finishSignedIn() {
    if (context.canPop()) {
      context.pop();
      return;
    }
    context.goNamed(AppRouteNames.mine);
  }
}

class _PasswordStrengthBar extends StatelessWidget {
  const _PasswordStrengthBar({required this.password});

  final String password;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final hasMixed =
        RegExp(r'[A-Za-z]').hasMatch(password) &&
        RegExp(r'[0-9]').hasMatch(password);
    final level = password.length < 8
        ? 1
        : (password.length >= 10 && hasMixed ? 3 : 2);
    final activeColor = switch (level) {
      1 => colorScheme.error,
      2 => colorScheme.tertiary,
      _ => colorScheme.primary,
    };

    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 4),
      child: Row(
        children: [
          for (var i = 1; i <= 3; i++) ...[
            if (i > 1) const SizedBox(width: 5),
            Expanded(
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 180),
                height: 4,
                decoration: BoxDecoration(
                  color: i <= level
                      ? activeColor
                      : colorScheme.surfaceContainerHighest,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
