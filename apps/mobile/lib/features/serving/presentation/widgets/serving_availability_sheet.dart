import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/api/submission_id.dart';
import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/action_error_message.dart';
import '../../../../shared/widgets/app_bottom_sheet_scaffold.dart';
import '../../../../shared/widgets/app_button.dart';
import '../../../../shared/widgets/filled_text_field.dart';
import '../../application/serving_actions.dart';
import '../../domain/serving_availability.dart';
import '../serving_presenters.dart';
import 'serving_date_time_field.dart';

class ServingAvailabilitySheet extends ConsumerStatefulWidget {
  const ServingAvailabilitySheet({super.key});

  static Future<bool> show(BuildContext context) async {
    return await showAppBottomSheet<bool>(
          context: context,
          useSafeArea: true,
          builder: (context) => const ServingAvailabilitySheet(),
        ) ??
        false;
  }

  @override
  ConsumerState<ServingAvailabilitySheet> createState() =>
      _ServingAvailabilitySheetState();
}

class _ServingAvailabilitySheetState
    extends ConsumerState<ServingAvailabilitySheet> {
  late DateTime _startsAt;
  late DateTime _endsAt;
  final _submission = SubmissionId();
  final _noteController = TextEditingController();
  ServingAvailabilityStatus _status = ServingAvailabilityStatus.available;
  String? _error;
  bool _isSubmitting = false;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    _startsAt = DateTime(now.year, now.month, now.day, now.hour + 1);
    _endsAt = _startsAt.add(const Duration(hours: 2));
  }

  @override
  void dispose() {
    _noteController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    return AppBottomSheetScaffold(
      safeAreaTop: false,
      padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            l10n.servingAvailabilitySheetTitle,
            style: Theme.of(context).textTheme.titleLarge
                ?.copyWith(fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 18),
          ServingFieldLabel(text: l10n.servingAvailabilityStatusLabel),
          DropdownButtonFormField<ServingAvailabilityStatus>(
            initialValue: _status,
            decoration: appFilledInputDecoration(
              context,
              hintText: l10n.servingAvailabilityStatusLabel,
            ),
            items: ServingAvailabilityStatus.values
                .map(
                  (status) => DropdownMenuItem(
                    value: status,
                    child: Text(servingAvailabilityStatusLabel(l10n, status)),
                  ),
                )
                .toList(growable: false),
            onChanged: _isSubmitting
                ? null
                : (value) {
                    if (value != null) {
                      setState(() => _status = value);
                    }
                  },
          ),
          const SizedBox(height: 14),
          ServingDateTimeField(
            label: l10n.servingAvailabilityStartLabel,
            value: _startsAt,
            icon: Icons.event_outlined,
            enabled: !_isSubmitting,
            onPressed: () => _selectDateTime(isStart: true),
          ),
          const SizedBox(height: 14),
          ServingDateTimeField(
            label: l10n.servingAvailabilityEndLabel,
            value: _endsAt,
            icon: Icons.event_available_outlined,
            enabled: !_isSubmitting,
            onPressed: () => _selectDateTime(isStart: false),
          ),
          const SizedBox(height: 14),
          AppFilledTextField(
            controller: _noteController,
            hintText: l10n.servingAvailabilityNoteHint,
            prefixIcon: const Icon(Icons.notes_outlined),
            maxLines: 3,
            minLines: 2,
            maxLength: ServingAvailabilityDraft.noteLimit.max,
            enabled: !_isSubmitting,
          ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            Text(
              _error!,
              style: Theme.of(context).textTheme.bodySmall
                  ?.copyWith(color: colorScheme.error),
            ),
          ],
          const SizedBox(height: 18),
          AppButton(
            label: l10n.servingAvailabilitySaveAction,
            icon: Icons.save_outlined,
            variant: AppButtonVariant.filled,
            loading: _isSubmitting,
            expanded: true,
            onPressed: _submit,
          ),
        ],
      ),
    );
  }

  Future<void> _selectDateTime({required bool isStart}) async {
    final current = isStart ? _startsAt : _endsAt;
    final value = await selectServingDateTime(context, current: current);
    if (value == null || !mounted) {
      return;
    }
    setState(() {
      if (isStart) {
        final duration = _endsAt.difference(_startsAt);
        _startsAt = value;
        _endsAt = value.add(duration.isNegative ? Duration.zero : duration);
      } else {
        _endsAt = value;
      }
      _error = null;
    });
  }

  Future<void> _submit() async {
    if (_isSubmitting) {
      return;
    }
    final l10n = AppLocalizations.of(context)!;
    if (!_endsAt.isAfter(_startsAt)) {
      setState(() {
        _error = l10n.servingAvailabilityInvalidRange;
      });
      return;
    }
    setState(() {
      _error = null;
      _isSubmitting = true;
    });
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await ref
          .read(servingActionsProvider)
          .addAvailability(
            ServingAvailabilityDraft(
              startsAt: _startsAt,
              endsAt: _endsAt,
              status: _status,
              note: _noteController.text,
            ),
            submission: _submission,
          );
      if (mounted) {
        Navigator.of(context).pop(true);
      }
    } on RequestTextTooLong catch (tooLong) {
      if (mounted) {
        setState(() {
          _isSubmitting = false;
          _error = l10n.textTooLongError(tooLong.max);
        });
      }
    } catch (error, stack) {
      errorReporter.reportFormSubmitFailure(
        error,
        stack,
        context: 'adding serving availability',
      );
      if (mounted) {
        // Shown in the sheet: a SnackBar would sit on the page under it.
        setState(() {
          _isSubmitting = false;
          _error = actionErrorMessage(
            error,
            fallback: l10n.actionFailedError,
            signInRequired: l10n.servingSignInRequired,
            requestInvalid: l10n.formRequestInvalidError,
            submissionConflict: l10n.submissionAlreadySentError,
          );
        });
      }
    }
  }
}
