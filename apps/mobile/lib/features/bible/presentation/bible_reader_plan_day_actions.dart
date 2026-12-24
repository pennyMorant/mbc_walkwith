import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../l10n/app_localizations.dart';
import '../../reading_plans/application/reading_plan_actions.dart';
import '../../reading_plans/application/reading_plan_progress.dart';
import '../../reading_plans/domain/reading_plan_session.dart';
import '../../reading_plans/presentation/reading_plan_action_error_message.dart';

/// Check-in for the reading-plan day a Bible reader session belongs to.
class BibleReaderPlanDayActions {
  const BibleReaderPlanDayActions({
    required this.context,
    required this.ref,
    required this.session,
  });

  final BuildContext context;
  final WidgetRef ref;
  final ReadingPlanSessionContext? session;

  /// The day as the plan screens show it, for use in `build`. A day
  /// outside an assignment cannot be checked in.
  ReadingPlanDayState watchDayState() {
    final planSession = session;
    if (planSession == null || !planSession.belongsToAssignment) {
      return ReadingPlanDayState.closed;
    }
    return ref.watch(
      readingPlanDayStateProvider((
        assignmentId: planSession.assignmentId!,
        dayId: planSession.dayId,
      )),
    );
  }

  /// Checks the day in. The banner follows [watchDayState], which the queue
  /// or the refreshed plans move to completed.
  Future<void> completeDay({
    required bool isCompleting,
    required ValueChanged<bool> onCompletingChanged,
  }) async {
    final planSession = session;
    if (planSession == null ||
        !planSession.belongsToAssignment ||
        isCompleting) {
      return;
    }
    final assignmentId = planSession.assignmentId!;
    onCompletingChanged(true);
    final l10n = AppLocalizations.of(context)!;
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      final result = await ref
          .read(readingPlanActionsProvider)
          .completeDay(assignmentId: assignmentId, dayId: planSession.dayId);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              result == ReadingPlanDayCheckin.completed
                  ? l10n.readingPlanDayCompletedMessage
                  : l10n.readingPlanCheckinQueuedMessage,
            ),
          ),
        );
      }
    } catch (error, stack) {
      // A day that cannot be sent is queued, so what gets here is a final
      // rejection from the server or a failure in the App, which is reported.
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'completing a reading plan day',
      );
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(readingPlanActionErrorMessage(l10n, error))),
        );
      }
    } finally {
      if (context.mounted) {
        onCompletingChanged(false);
      }
    }
  }
}
