import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/member_auth_code_limit.dart';
import '../../../core/identity/member_session_repository.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/backend_message.dart';
import '../../../shared/widgets/app_button.dart';
import '../../../shared/widgets/filled_text_field.dart';
import 'widgets/member_auth_account_row.dart';
import 'widgets/member_auth_inline_error.dart';
import 'widgets/member_auth_page_layout.dart';
import 'widgets/member_password_field.dart';

final _recoveryEmailPattern = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

class MemberPasswordRecoveryPage extends ConsumerStatefulWidget {
  const MemberPasswordRecoveryPage({super.key, this.email});
  final String? email;

  @override
  ConsumerState<MemberPasswordRecoveryPage> createState() =>
      _MemberPasswordRecoveryPageState();
}

class _MemberPasswordRecoveryPageState
    extends ConsumerState<MemberPasswordRecoveryPage> {
  late final TextEditingController _emailController;
  final _codeController = TextEditingController();
  final _passwordController = TextEditingController();
  MemberCodeRequestResult? _request;
  bool _loading = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _emailController = TextEditingController(text: widget.email ?? '');
  }

  @override
  void dispose() {
    _emailController.dispose();
    _codeController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final request = _request;
    return PopScope(
      canPop: !_loading,
      child: MemberAuthPageLayout(
        title: l10n.memberPasswordResetTitle,
        body: request == null
            ? l10n.memberPasswordResetRequestBody
            : l10n.memberPasswordResetCodeBody,
        eyebrow: l10n.appTitle,
        stepLabel: request == null ? '1 / 2' : '2 / 2',
        children: [
          if (request == null)
            AppFilledTextField(
              controller: _emailController,
              enabled: !_loading,
              autofillHints: const [AutofillHints.email],
              keyboardType: TextInputType.emailAddress,
              textInputAction: TextInputAction.done,
              hintText: l10n.memberEmailLabel,
              prefixIcon: const Icon(Icons.mail_outline),
              onChanged: (_) => _clearError(),
              onSubmitted: (_) => _requestCode(),
            ),
          if (request != null) ...[
            MemberAuthAccountRow(
              email: _emailController.text.trim().toLowerCase(),
              actionLabel: l10n.memberChangeEmailAction,
              onPressed: _loading
                  ? null
                  : () => setState(() {
                      _request = null;
                      _codeController.clear();
                      _error = null;
                    }),
            ),
            const SizedBox(height: 16),
            AppFilledTextField(
              controller: _codeController,
              enabled: !_loading,
              maxLength: memberAuthCodeLimit.max,
              showsCounter: false,
              autofocus: true,
              autofillHints: const [AutofillHints.oneTimeCode],
              keyboardType: TextInputType.number,
              textInputAction: TextInputAction.next,
              hintText: l10n.memberCodeLabel,
              prefixIcon: const Icon(Icons.pin_outlined),
              onChanged: (_) => _clearError(),
            ),
            const SizedBox(height: 12),
            MemberPasswordField(
              controller: _passwordController,
              enabled: !_loading,
              autofillHints: const [AutofillHints.newPassword],
              textInputAction: TextInputAction.done,
              hintText: l10n.memberPasswordLabel,
              onChanged: (_) => _clearError(),
              onSubmitted: (_) => _confirm(request),
            ),
            if (kDebugMode && request.devCode != null) ...[
              const SizedBox(height: 8),
              Text('Dev code: ${request.devCode}'),
            ],
          ],
          if (_error != null) ...[
            const SizedBox(height: 10),
            MemberAuthInlineError(message: _error!),
          ],
          const SizedBox(height: 18),
          AppButton(
            label: request == null
                ? l10n.memberNextAction
                : l10n.memberPasswordResetAction,
            variant: AppButtonVariant.filled,
            shape: AppButtonShape.stadium,
            minHeight: 52,
            loading: _loading,
            expanded: true,
            onPressed: _loading
                ? null
                : request == null
                ? _requestCode
                : () => _confirm(request),
          ),
        ],
      ),
    );
  }

  void _clearError() {
    if (_error != null) {
      setState(() => _error = null);
    }
  }

  Future<void> _requestCode() async {
    final l10n = AppLocalizations.of(context)!;
    final email = _emailController.text.trim().toLowerCase();
    if (!_recoveryEmailPattern.hasMatch(email)) {
      setState(() => _error = l10n.memberInvalidEmail);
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
          .requestPasswordReset(email: email);
      if (mounted) setState(() => _request = result);
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'requesting a password reset code',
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

  /// Leaves for the sign-in page with [email] filled in, keeping the screens
  /// below: back to the sign-in page that opened recovery, which takes the
  /// email as this route's result, otherwise a sign-in page in its place.
  void _returnToSignIn(String email) {
    final matches = GoRouter.of(context)
        .routerDelegate
        .currentConfiguration
        .matches;
    final below = matches.length < 2 ? null : matches[matches.length - 2].route;
    if (below is GoRoute && below.name == AppRouteNames.memberLoginEmail) {
      context.pop(email);
      return;
    }
    context.replaceNamed(AppRouteNames.memberLoginEmail, extra: email);
  }

  Future<void> _confirm(MemberCodeRequestResult request) async {
    final l10n = AppLocalizations.of(context)!;
    final code = _codeController.text.trim();
    final password = _passwordController.text;
    if (code.isEmpty) {
      setState(() => _error = l10n.memberCodeLabel);
      return;
    }
    if (password.isEmpty) {
      setState(() => _error = l10n.memberPasswordLabel);
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await ref
          .read(memberSessionProvider.notifier)
          .confirmPasswordReset(
            challengeId: request.challengeId,
            code: code,
            password: password,
          );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(l10n.memberPasswordResetComplete)),
        );
        _returnToSignIn(_emailController.text.trim().toLowerCase());
      }
    } on RequestTextTooLong catch (tooLong) {
      if (mounted) setState(() => _error = l10n.textTooLongError(tooLong.max));
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'confirming a password reset',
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
}
