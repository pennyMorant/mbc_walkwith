import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/api/submission_id.dart';
import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../../core/identity/current_member.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/action_error_message.dart';
import '../../../../shared/widgets/app_bottom_sheet_scaffold.dart';
import '../../../../shared/widgets/app_button.dart';
import '../../../../shared/widgets/filled_text_field.dart';
import '../../../../shared/widgets/session_restore_error_notice.dart';
import '../../application/care_actions.dart';
import '../../domain/care_request.dart';

class CareRequestSheet extends ConsumerStatefulWidget {
  const CareRequestSheet({super.key});

  static Future<void> show(BuildContext context) {
    return showAppBottomSheet<void>(
      context: context,
      builder: (context) => const CareRequestSheet(),
    );
  }

  @override
  ConsumerState<CareRequestSheet> createState() => _CareRequestSheetState();
}

class _CareRequestSheetState extends ConsumerState<CareRequestSheet> {
  final _titleController = TextEditingController();
  final _bodyController = TextEditingController();
  // This form's submission: kept while it is retried, new when it reopens.
  final _submission = SubmissionId();
  CarePrivacyLevel _privacyLevel = CarePrivacyLevel.pastoralOnly;
  bool _isSubmitting = false;
  String? _error;

  @override
  void dispose() {
    _titleController.dispose();
    _bodyController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    // Only enables the form; the action resolves who submits. A restoring
    // session keeps the form disabled without asking a guest to sign in.
    final member = ref.watch(currentMemberProvider);
    final isMember = member.value != null;
    final isGuest = member.hasValue && !isMember;

    return AppBottomSheetScaffold(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            l10n.careSubmitTitle,
            style: Theme.of(context).textTheme.titleLarge
                ?.copyWith(fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 12),
          if (member.hasError && !member.hasValue)
            const SessionRestoreErrorNotice()
          else
            Text(
              isGuest ? l10n.careSignInRequired : l10n.careSubmitBody,
              style: Theme.of(context).textTheme.bodyMedium
                  ?.copyWith(color: colorScheme.onSurfaceVariant),
            ),
          const SizedBox(height: 18),
          AppFilledTextField(
            controller: _titleController,
            enabled: isMember && !_isSubmitting,
            maxLength: careRequestTitleLimit.max,
            textInputAction: TextInputAction.next,
            hintText: l10n.careTitleLabel,
          ),
          const SizedBox(height: 10),
          AppFilledTextField(
            controller: _bodyController,
            enabled: isMember && !_isSubmitting,
            maxLength: careRequestBodyLimit.max,
            minLines: 4,
            maxLines: 7,
            textInputAction: TextInputAction.newline,
            hintText: l10n.careBodyLabel,
          ),
          const SizedBox(height: 10),
          DropdownButtonFormField<CarePrivacyLevel>(
            isExpanded: true,
            initialValue: _privacyLevel,
            decoration: appFilledInputDecoration(
              context,
              hintText: l10n.carePrivacyLabel,
            ),
            items: [
              DropdownMenuItem(
                value: CarePrivacyLevel.pastoralOnly,
                child: Text(l10n.carePrivacyPastoralOnly),
              ),
              DropdownMenuItem(
                value: CarePrivacyLevel.assignedTeam,
                child: Text(l10n.carePrivacyAssignedTeam),
              ),
              DropdownMenuItem(
                value: CarePrivacyLevel.adminRestricted,
                child: Text(l10n.carePrivacyAdminRestricted),
              ),
            ],
            onChanged: !isMember || _isSubmitting
                ? null
                : (value) {
                    if (value != null) {
                      setState(() => _privacyLevel = value);
                    }
                  },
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
            label: l10n.careSubmitAction,
            icon: Icons.send_outlined,
            variant: AppButtonVariant.filled,
            loading: _isSubmitting,
            expanded: true,
            onPressed: isMember ? _submit : null,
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
    final title = _titleController.text.trim();
    final body = _bodyController.text.trim();
    if (title.isEmpty || body.isEmpty) {
      setState(() => _error = l10n.careValidationError);
      return;
    }

    setState(() {
      _isSubmitting = true;
      _error = null;
    });
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await ref
          .read(careActionsProvider)
          .submit(
            submission: _submission,
            title: title,
            body: body,
            privacyLevel: _privacyLevel,
          );
      if (mounted) {
        navigator.pop();
        messenger.showSnackBar(
          SnackBar(content: Text(l10n.careSubmittedMessage)),
        );
      }
    } on RequestTextTooLong catch (tooLong) {
      if (mounted) {
        setState(() => _error = l10n.textTooLongError(tooLong.max));
      }
    } catch (error, stack) {
      errorReporter.reportFormSubmitFailure(
        error,
        stack,
        context: 'submitting a care request',
      );
      if (mounted) {
        setState(
          () => _error = actionErrorMessage(
            error,
            fallback: l10n.actionFailedError,
            signInRequired: l10n.careSignInRequired,
            requestInvalid: l10n.formRequestInvalidError,
            submissionConflict: l10n.submissionAlreadySentError,
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _isSubmitting = false);
      }
    }
  }
}
