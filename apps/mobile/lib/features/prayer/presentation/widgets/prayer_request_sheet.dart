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
import '../../application/prayer_actions.dart';
import '../../domain/prayer_request.dart';

class PrayerRequestSheet extends ConsumerStatefulWidget {
  const PrayerRequestSheet({super.key});

  static Future<void> show(BuildContext context) {
    return showAppBottomSheet<void>(
      context: context,
      builder: (context) => const PrayerRequestSheet(),
    );
  }

  @override
  ConsumerState<PrayerRequestSheet> createState() => _PrayerRequestSheetState();
}

class _PrayerRequestSheetState extends ConsumerState<PrayerRequestSheet> {
  final _titleController = TextEditingController();
  final _bodyController = TextEditingController();
  final _nameController = TextEditingController();
  // This form's submission: kept while it is retried, new when it reopens.
  final _submission = SubmissionId();
  PrayerVisibility _visibility = PrayerVisibility.private;
  bool _isSubmitting = false;
  String? _error;

  @override
  void dispose() {
    _titleController.dispose();
    _bodyController.dispose();
    _nameController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    // Only chooses the form; the action resolves who submits. A restoring
    // session is neither guest nor member: the form waits for it.
    final member = ref.watch(currentMemberProvider);
    final isMember = member.value != null;
    final isGuest = member.hasValue && !isMember;

    return AppBottomSheetScaffold(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            l10n.prayerSubmitTitle,
            style: Theme.of(context).textTheme.titleLarge
                ?.copyWith(fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 12),
          if (member.hasValue)
            Text(
              isMember
                  ? l10n.prayerMemberSubmitBody
                  : l10n.prayerGuestSubmitBody,
              style: Theme.of(context).textTheme.bodyMedium
                  ?.copyWith(color: colorScheme.onSurfaceVariant),
            )
          else if (member.hasError)
            const SessionRestoreErrorNotice()
          else
            const LinearProgressIndicator(),
          const SizedBox(height: 18),
          AppFilledTextField(
            controller: _titleController,
            enabled: !_isSubmitting,
            maxLength: prayerRequestTitleLimit.max,
            textInputAction: TextInputAction.next,
            hintText: l10n.prayerTitleLabel,
          ),
          const SizedBox(height: 10),
          AppFilledTextField(
            controller: _bodyController,
            enabled: !_isSubmitting,
            maxLength: prayerRequestBodyLimit.max,
            minLines: 4,
            maxLines: 7,
            textInputAction: TextInputAction.newline,
            hintText: l10n.prayerBodyLabel,
          ),
          if (isGuest) ...[
            const SizedBox(height: 10),
            AppFilledTextField(
              controller: _nameController,
              enabled: !_isSubmitting,
              maxLength: prayerSubmitterNameLimit.max,
              textInputAction: TextInputAction.done,
              hintText: l10n.prayerNameLabel,
            ),
          ],
          const SizedBox(height: 14),
          SegmentedButton<PrayerVisibility>(
            segments: [
              ButtonSegment(
                value: PrayerVisibility.private,
                icon: const Icon(Icons.lock_outline),
                label: Text(l10n.prayerVisibilityPrivate),
              ),
              if (isMember)
                ButtonSegment(
                  value: PrayerVisibility.members,
                  icon: const Icon(Icons.groups_outlined),
                  label: Text(l10n.prayerVisibilityMembers),
                ),
            ],
            selected: {_visibility},
            onSelectionChanged: _isSubmitting
                ? null
                : (values) {
                    setState(() {
                      _visibility = values.first;
                    });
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
            label: l10n.prayerSubmitAction,
            icon: Icons.send_outlined,
            variant: AppButtonVariant.filled,
            loading: _isSubmitting,
            expanded: true,
            onPressed: member.hasValue ? _submit : null,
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
      setState(() {
        _error = l10n.prayerValidationError;
      });
      return;
    }

    setState(() {
      _isSubmitting = true;
      _error = null;
    });
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await ref
          .read(prayerActionsProvider)
          .submit(
            submission: _submission,
            title: title,
            body: body,
            visibility: _visibility,
            submitterName: _nameController.text.trim(),
          );
      if (mounted) {
        navigator.pop();
        messenger.showSnackBar(
          SnackBar(content: Text(l10n.prayerSubmittedMessage)),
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
        context: 'submitting a prayer request',
      );
      if (mounted) {
        setState(() {
          _error = actionErrorMessage(
            error,
            fallback: l10n.actionFailedError,
            requestInvalid: l10n.formRequestInvalidError,
            featureDisabled: l10n.featureTurnedOffError,
            submissionConflict: l10n.submissionAlreadySentError,
          );
        });
      }
    } finally {
      if (mounted) {
        setState(() {
          _isSubmitting = false;
        });
      }
    }
  }
}
