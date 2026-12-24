import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/api/api_error.dart';
import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../../core/identity/current_member.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/life_action_error_message.dart';
import '../../../../shared/widgets/app_bottom_sheet_scaffold.dart';
import '../../../../shared/widgets/app_button.dart';
import '../../../../shared/widgets/filled_text_field.dart';
import '../../application/newcomer_actions.dart';
import '../../domain/newcomer_form.dart';

class NewcomerWelcomeSheet extends ConsumerStatefulWidget {
  const NewcomerWelcomeSheet({super.key});

  static Future<void> show(BuildContext context) {
    return showAppBottomSheet<void>(
      context: context,
      builder: (context) => const NewcomerWelcomeSheet(),
    );
  }

  @override
  ConsumerState<NewcomerWelcomeSheet> createState() =>
      _NewcomerWelcomeSheetState();
}

class _NewcomerWelcomeSheetState extends ConsumerState<NewcomerWelcomeSheet> {
  final _nameController = TextEditingController();
  final _emailController = TextEditingController();
  final _phoneController = TextEditingController();
  final _interestController = TextEditingController();
  bool _isSubmitting = false;
  String? _error;

  @override
  void dispose() {
    _nameController.dispose();
    _emailController.dispose();
    _phoneController.dispose();
    _interestController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    // Only chooses the intro text; the submission resolves its own identity.
    final isMember = ref.watch(currentMemberProvider).value != null;

    return AppBottomSheetScaffold(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(Icons.waving_hand_outlined, color: colorScheme.primary),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  l10n.newcomerSheetTitle,
                  style: Theme.of(context).textTheme.titleLarge
                      ?.copyWith(fontWeight: FontWeight.w800),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            isMember
                ? l10n.newcomerSheetMemberBody
                : l10n.newcomerSheetGuestBody,
            style: Theme.of(context).textTheme.bodyMedium
                ?.copyWith(color: colorScheme.onSurfaceVariant),
          ),
          const SizedBox(height: 18),
          AppFilledTextField(
            controller: _nameController,
            enabled: !_isSubmitting,
            maxLength: NewcomerForm.maxNameLength,
            textInputAction: TextInputAction.next,
            hintText: l10n.newcomerNameLabel,
          ),
          const SizedBox(height: 10),
          AppFilledTextField(
            controller: _emailController,
            enabled: !_isSubmitting,
            keyboardType: TextInputType.emailAddress,
            textInputAction: TextInputAction.next,
            hintText: l10n.newcomerEmailLabel,
          ),
          const SizedBox(height: 10),
          AppFilledTextField(
            controller: _phoneController,
            enabled: !_isSubmitting,
            maxLength: NewcomerForm.maxPhoneLength,
            keyboardType: TextInputType.phone,
            textInputAction: TextInputAction.next,
            hintText: l10n.newcomerPhoneLabel,
          ),
          const SizedBox(height: 10),
          AppFilledTextField(
            controller: _interestController,
            enabled: !_isSubmitting,
            maxLength: NewcomerForm.maxInterestLength,
            minLines: 3,
            maxLines: 5,
            textInputAction: TextInputAction.newline,
            hintText: l10n.newcomerInterestLabel,
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(
              _error!,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: colorScheme.error,
                fontWeight: FontWeight.w700,
              ),
            ),
          ],
          const SizedBox(height: 18),
          AppButton(
            onPressed: _isSubmitting ? null : _submit,
            icon: Icons.send_outlined,
            label: l10n.newcomerSubmitAction,
            loading: _isSubmitting,
            expanded: true,
            variant: AppButtonVariant.filled,
          ),
        ],
      ),
    );
  }

  Future<void> _submit() async {
    if (_isSubmitting) {
      return;
    }
    final l10n = AppLocalizations.of(context)!;
    final navigator = Navigator.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final form = NewcomerForm(
      displayName: _nameController.text,
      email: _emailController.text,
      phone: _phoneController.text,
      interest: _interestController.text,
      preferredLanguage: Localizations.localeOf(context).toLanguageTag(),
    );

    setState(() {
      _isSubmitting = true;
      _error = null;
    });
    // The sheet can close while the identity resolves; ref is unusable then.
    final errorReporter = ref.read(appErrorReporterProvider);
    final actions = ref.read(newcomerActionsProvider);
    try {
      await actions.submit(form);
      if (mounted) {
        navigator.pop();
        messenger.showSnackBar(
          SnackBar(content: Text(l10n.newcomerSubmittedMessage)),
        );
      }
    } on NewcomerFormInvalid catch (invalid) {
      if (mounted) {
        setState(() => _error = _formProblemMessage(l10n, invalid.problem));
      }
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'submitting a newcomer welcome form',
      );
      if (mounted) {
        setState(() => _error = _submitErrorMessage(l10n, error));
      }
    } finally {
      if (mounted) {
        setState(() => _isSubmitting = false);
      }
    }
  }
}

String _formProblemMessage(
  AppLocalizations l10n,
  NewcomerFormProblem problem,
) => switch (problem) {
  NewcomerFormProblem.nameMissing => l10n.newcomerNameValidationError,
  NewcomerFormProblem.nameTooLong => l10n.newcomerNameTooLongError(
    NewcomerForm.maxNameLength,
  ),
  NewcomerFormProblem.emailInvalid => l10n.newcomerEmailValidationError,
  NewcomerFormProblem.phoneTooLong => l10n.newcomerPhoneTooLongError(
    NewcomerForm.maxPhoneLength,
  ),
  NewcomerFormProblem.interestTooLong => l10n.newcomerInterestTooLongError(
    NewcomerForm.maxInterestLength,
  ),
  NewcomerFormProblem.contactMissing => l10n.newcomerContactValidationError,
};

/// The backend's `validation_failed` is the request schema refusing a form
/// the App's check let through; its message is developer text, so the
/// member sees the sheet's own copy.
String _submitErrorMessage(AppLocalizations l10n, Object error) {
  if (error is ApiError && error.code == 'validation_failed') {
    return l10n.newcomerRequestInvalidError;
  }
  return lifeActionErrorMessage(error, fallback: l10n.lifeActionError);
}
