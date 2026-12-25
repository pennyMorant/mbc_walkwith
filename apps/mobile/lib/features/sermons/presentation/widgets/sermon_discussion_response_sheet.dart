import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/api/api_error.dart';
import '../../../../core/api/submission_id.dart';
import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_bottom_sheet_scaffold.dart';
import '../../../../shared/widgets/app_button.dart';
import '../../../../shared/widgets/filled_text_field.dart';
import '../../application/sermon_discussion_actions.dart';
import '../../domain/sermon_discussion_guide.dart';
import '../../domain/sermon_discussion_response_limit.dart';

class SermonDiscussionResponseSheet extends ConsumerStatefulWidget {
  const SermonDiscussionResponseSheet({super.key, required this.guide});

  final SermonDiscussionGuide guide;

  @override
  ConsumerState<SermonDiscussionResponseSheet> createState() {
    return _SermonDiscussionResponseSheetState();
  }
}

class _SermonDiscussionResponseSheetState
    extends ConsumerState<SermonDiscussionResponseSheet> {
  final _controller = TextEditingController();
  // This form's submission: kept while it is retried, new when it reopens.
  final _submission = SubmissionId();
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return AppBottomSheetScaffold(
      safeAreaTop: false,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            l10n.sermonDiscussionResponseTitle,
            style: Theme.of(context).textTheme.titleLarge
                ?.copyWith(fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 8),
          Text(
            l10n.sermonDiscussionResponsePrivateNote,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              color: Theme.of(context).colorScheme.onSurfaceVariant,
            ),
          ),
          const SizedBox(height: 14),
          AppFilledTextField(
            controller: _controller,
            maxLines: 5,
            minLines: 3,
            maxLength: sermonDiscussionResponseLimit.max,
            hintText: l10n.sermonDiscussionResponseHint,
          ),
          // In the sheet: a SnackBar would show behind it.
          if (_error != null) ...[
            const SizedBox(height: 8),
            Text(
              _error!,
              style: Theme.of(context).textTheme.bodySmall
                  ?.copyWith(color: Theme.of(context).colorScheme.error),
            ),
          ],
          const SizedBox(height: 16),
          Align(
            alignment: Alignment.centerRight,
            child: AppButton(
              label: l10n.sermonDiscussionSubmitAction,
              icon: Icons.send_outlined,
              loading: _submitting,
              variant: AppButtonVariant.filled,
              onPressed: _submit,
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _submit() async {
    if (_submitting) {
      return;
    }
    final content = _controller.text.trim();
    if (content.isEmpty) {
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await ref
          .read(sermonDiscussionActionsProvider)
          .submitResponse(
            submission: _submission,
            guideId: widget.guide.id,
            content: content,
          );
      if (mounted) {
        Navigator.of(context).pop(true);
      }
    } on RequestTextTooLong catch (tooLong) {
      if (mounted) {
        setState(
          () =>
              _error = AppLocalizations.of(context)!
                  .textTooLongError(tooLong.max),
        );
      }
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'sharing a sermon discussion response',
      );
      if (mounted) {
        final l10n = AppLocalizations.of(context)!;
        setState(
          () => _error = error is ApiError && error.isSubmissionConflict
              ? l10n.submissionAlreadySentError
              : l10n.sermonDiscussionError,
        );
      }
    } finally {
      if (mounted) {
        setState(() => _submitting = false);
      }
    }
  }
}
