import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../l10n/app_localizations.dart';
import '../application/reading_plan_actions.dart';
import 'reading_plan_action_error_message.dart';

/// The report context of a day check-in that failed in the App.
const readingPlanCheckinReportContext = 'completing a reading plan day';

/// Checks [dayId] of [assignmentId] in for every screen that offers it, the
/// plan detail sheet and the Bible reader's plan banner, so both tell the
/// member the same:
///
/// - recorded by the server: nothing, the day shows completed;
/// - waiting in the offline queue: "saved offline", since the day shows
///   completed before it is sent;
/// - refused or failed: [readingPlanActionErrorMessage]. A failure that is
///   not the backend's answer or the network is reported as
///   [readingPlanCheckinReportContext].
Future<void> checkInReadingPlanDay({
  required BuildContext context,
  required WidgetRef ref,
  required String assignmentId,
  required String dayId,
}) async {
  final actions = ref.read(readingPlanActionsProvider);
  final errorReporter = ref.read(appErrorReporterProvider);
  try {
    final result = await actions.completeDay(
      assignmentId: assignmentId,
      dayId: dayId,
    );
    if (result == ReadingPlanDayCheckin.queued && context.mounted) {
      _showMessage(
        context,
        AppLocalizations.of(context)!.readingPlanCheckinQueuedMessage,
      );
    }
  } catch (error, stack) {
    // A day that cannot be sent is queued, so what gets here is a final
    // rejection from the server or a failure in the App.
    errorReporter.reportUnlessExpected(
      error,
      stack,
      context: readingPlanCheckinReportContext,
    );
    if (context.mounted) {
      _showMessage(
        context,
        readingPlanActionErrorMessage(AppLocalizations.of(context)!, error),
      );
    }
  }
}

void _showMessage(BuildContext context, String message) {
  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
}
