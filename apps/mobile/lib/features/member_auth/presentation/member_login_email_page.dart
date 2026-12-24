import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/member_session_repository.dart';
import '../../../core/settings/app_settings.dart';
import '../../../core/settings/app_settings_repository.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/backend_message.dart';
import '../../../shared/widgets/app_button.dart';
import '../../../shared/widgets/filled_text_field.dart';
import 'widgets/member_auth_inline_error.dart';
import 'widgets/member_auth_page_layout.dart';
import 'widgets/member_federated_auth_actions.dart';
import 'widgets/member_password_field.dart';

final _authEmailPattern = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

class MemberLoginEmailPage extends ConsumerStatefulWidget {
  const MemberLoginEmailPage({super.key, this.initialEmail});

  final String? initialEmail;

  @override
  ConsumerState<MemberLoginEmailPage> createState() =>
      _MemberLoginEmailPageState();
}

class _MemberLoginEmailPageState extends ConsumerState<MemberLoginEmailPage> {
  late final TextEditingController _emailController;
  final _passwordController = TextEditingController();
  bool _isLoading = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _emailController = TextEditingController(text: widget.initialEmail ?? '');
  }

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final settings = ref
        .watch(appSettingsProvider)
        .maybeWhen(
          data: (settings) => settings,
          orElse: () => AppSettings.unavailable,
        );

    return PopScope(
      canPop: !_isLoading,
      child: MemberAuthPageLayout(
        title: l10n.memberLoginEmailTitle,
        body: l10n.memberLoginEmailBody,
        eyebrow: l10n.appTitle,
        children: [
          if (settings.memberRegistrationOpen) ...[
            MemberAuthModeSwitcher(
              isSignIn: true,
              signInLabel: l10n.memberSignInAction,
              registerLabel: l10n.memberRegisterAction,
              onSelectSignIn: () {},
              onSelectRegister: () {
                if (_isLoading) return;
                context.replaceNamed(AppRouteNames.memberRegister);
              },
            ),
            const SizedBox(height: 18),
          ],
          AutofillGroup(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                AppFilledTextField(
                  controller: _emailController,
                  enabled: !_isLoading,
                  autofillHints: const [AutofillHints.email],
                  keyboardType: TextInputType.emailAddress,
                  textInputAction: TextInputAction.next,
                  autofocus: _emailController.text.isEmpty,
                  hintText: l10n.memberEmailLabel,
                  prefixIcon: const Icon(Icons.mail_outline),
                  onChanged: (_) => _clearError(),
                ),
                const SizedBox(height: 12),
                MemberPasswordField(
                  controller: _passwordController,
                  enabled: !_isLoading,
                  autofillHints: const [AutofillHints.password],
                  textInputAction: TextInputAction.done,
                  autofocus: _emailController.text.isNotEmpty,
                  hintText: l10n.memberPasswordLabel,
                  onChanged: (_) => _clearError(),
                  onSubmitted: (_) => _signIn(),
                ),
              ],
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 10),
            MemberAuthInlineError(message: _error!),
          ],
          const SizedBox(height: 4),
          Align(
            alignment: Alignment.centerRight,
            child: AppButton(
              label: l10n.memberForgotPasswordAction,
              variant: AppButtonVariant.text,
              minHeight: 40,
              onPressed: _isLoading ? null : _recoverPassword,
            ),
          ),
          const SizedBox(height: 10),
          AppButton(
            label: l10n.memberSignInAction,
            variant: AppButtonVariant.filled,
            shape: AppButtonShape.stadium,
            minHeight: 52,
            loading: _isLoading,
            expanded: true,
            onPressed: _isLoading ? null : _signIn,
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

  /// Opens password recovery. After a reset it returns here with the email
  /// it reset, to sign in with the new password.
  Future<void> _recoverPassword() async {
    final email = _emailController.text.trim().toLowerCase();
    final resetEmail = await context.pushNamed<String>(
      AppRouteNames.memberPasswordRecovery,
      extra: email.isEmpty ? null : email,
    );
    if (resetEmail == null || !mounted) {
      return;
    }
    _emailController.text = resetEmail;
    _passwordController.clear();
    setState(() => _error = null);
  }

  Future<void> _signIn() async {
    final l10n = AppLocalizations.of(context)!;
    final email = _emailController.text.trim().toLowerCase();
    final password = _passwordController.text;
    if (!_authEmailPattern.hasMatch(email)) {
      setState(() => _error = l10n.memberInvalidEmail);
      return;
    }
    if (password.isEmpty) {
      setState(() => _error = l10n.memberPasswordLabel);
      return;
    }

    setState(() {
      _isLoading = true;
      _error = null;
    });
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await ref
          .read(memberSessionProvider.notifier)
          .login(email: email, password: password);
      TextInput.finishAutofillContext();
      if (mounted) {
        _finishSignedIn();
      }
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'signing in with a password',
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
      if (mounted) {
        setState(() => _isLoading = false);
      }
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
