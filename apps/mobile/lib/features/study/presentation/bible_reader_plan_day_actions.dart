import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../l10n/app_localizations.dart';
import '../application/reading_plan_actions.dart';
import '../domain/reading_plan_session.dart';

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

  /// Whether this day's check-in is waiting in the offline queue.
  bool get isDayQueued {
    final planSession = session;
    return planSession != null &&
        planSession.assignmentId != null &&
        planSession.assignmentId!.isNotEmpty &&
        ref
            .read(readingPlanActionsProvider)
            .isDayQueued(
              assignmentId: planSession.assignmentId!,
              dayId: planSession.dayId,
            );
  }

  Future<void> completeDay({
    required bool isCompleting,
    required ValueChanged<bool> onCompletingChanged,
    required VoidCallback onCompleted,
  }) async {
    final planSession = session;
    final assignmentId = planSession?.assignmentId;
    if (planSession == null ||
        assignmentId == null ||
        assignmentId.isEmpty ||
        isCompleting) {
      return;
    }
    onCompletingChanged(true);
    final l10n = AppLocalizations.of(context)!;
    try {
      final result = await ref
          .read(readingPlanActionsProvider)
          .completeDay(assignmentId: assignmentId, dayId: planSession.dayId);
      if (context.mounted) {
        onCompleted();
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
    } catch (_) {
      if (context.mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(l10n.readingPlanActionError)));
      }
    } finally {
      if (context.mounted) {
        onCompletingChanged(false);
      }
    }
  }
}
