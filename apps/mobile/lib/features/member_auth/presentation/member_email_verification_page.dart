import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/member_auth_code_limit.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/backend_message.dart';
import '../../../shared/widgets/app_button.dart';
import '../../../shared/widgets/filled_text_field.dart';
import '../../../core/identity/member_session_repository.dart';
import 'widgets/member_auth_account_row.dart';
import 'widgets/member_auth_inline_error.dart';
import 'widgets/member_auth_page_layout.dart';

class MemberEmailVerificationPage extends ConsumerStatefulWidget {
  const MemberEmailVerificationPage({super.key, required this.request});
  final MemberCodeRequestResult? request;

  @override
  ConsumerState<MemberEmailVerificationPage> createState() =>
      _MemberEmailVerificationPageState();
}

class _MemberEmailVerificationPageState
    extends ConsumerState<MemberEmailVerificationPage> {
  final _codeController = TextEditingController();
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _codeController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final request = widget.request;
    if (request == null) {
      return MemberAuthPageLayout(
        title: l10n.memberRegisterAction,
        eyebrow: l10n.appTitle,
        children: [
          AppButton(
            label: l10n.memberBackToSignInAction,
            variant: AppButtonVariant.filled,
            shape: AppButtonShape.stadium,
            minHeight: 52,
            expanded: true,
            onPressed: () => context.replaceNamed(AppRouteNames.memberRegister),
          ),
        ],
      );
    }
    return PopScope(
      canPop: !_loading,
      child: MemberAuthPageLayout(
        title: l10n.memberVerifyEmailAction,
        eyebrow: l10n.appTitle,
        stepLabel: '2 / 2',
        children: [
          if (request.maskedEmail != null &&
              request.maskedEmail!.trim().isNotEmpty) ...[
            MemberAuthAccountRow(
              email: request.maskedEmail!,
              actionLabel: l10n.memberChangeEmailAction,
              onPressed: _loading
                  ? null
                  : () => context.replaceNamed(AppRouteNames.memberRegister),
            ),
            const SizedBox(height: 18),
          ],
          AppFilledTextField(
            controller: _codeController,
            enabled: !_loading,
            maxLength: memberAuthCodeLimit.max,
            showsCounter: false,
            autofocus: true,
            autofillHints: const [AutofillHints.oneTimeCode],
            keyboardType: TextInputType.number,
            textInputAction: TextInputAction.done,
            hintText: l10n.memberCodeLabel,
            prefixIcon: const Icon(Icons.pin_outlined),
            onChanged: (_) {
              if (_error != null) setState(() => _error = null);
            },
            onSubmitted: (_) => _verify(request),
          ),
          if (kDebugMode && request.devCode != null) ...[
            const SizedBox(height: 8),
            Text('Dev code: ${request.devCode}'),
          ],
          if (_error != null) ...[
            const SizedBox(height: 10),
            MemberAuthInlineError(message: _error!),
          ],
          const SizedBox(height: 18),
          AppButton(
            label: l10n.memberVerifyEmailAction,
            variant: AppButtonVariant.filled,
            shape: AppButtonShape.stadium,
            minHeight: 52,
            loading: _loading,
            expanded: true,
            onPressed: _loading ? null : () => _verify(request),
          ),
        ],
      ),
    );
  }

  Future<void> _verify(MemberCodeRequestResult request) async {
    final l10n = AppLocalizations.of(context)!;
    final code = _codeController.text.trim();
    if (code.isEmpty) {
      setState(() => _error = l10n.memberCodeLabel);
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
          .verifyCode(challengeId: request.challengeId, code: code);
      if (!mounted) return;
      if (result.session != null) {
        _finishSignedIn();
      } else {
        setState(
          () =>
              _error = AppLocalizations.of(context)!
                  .memberRegistrationPendingApproval,
        );
      }
    } on RequestTextTooLong catch (tooLong) {
      if (mounted) setState(() => _error = l10n.textTooLongError(tooLong.max));
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'verifying a registration email',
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
