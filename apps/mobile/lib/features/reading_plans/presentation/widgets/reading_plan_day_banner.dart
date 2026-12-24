import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/session_retry.dart';
import '../../application/reading_plan_progress.dart';
import '../../application/reading_plan_providers.dart';
import '../../domain/reading_plan_session.dart';
import '../reading_plan_day_checkin.dart';
import 'reading_plan_session_banner.dart';

/// The reading plan day a Bible reader shows: the plan, the passage, the
/// day's next passage and its check-in. The day's state is the plan
/// screens' (`readingPlanDayStateProvider`) and the check-in the plan
/// detail sheet's ([checkInReadingPlanDay]); the reader only places it.
class ReadingPlanDayBanner extends ConsumerStatefulWidget {
  const ReadingPlanDayBanner({
    super.key,
    required this.session,
    required this.title,
    required this.onBackToPlan,
    required this.onNextReference,
  });

  /// The plan day; null when the reader's route lost it, and then the day
  /// cannot be checked in.
  final ReadingPlanSessionContext? session;

  /// The plan's title; "My reading plans" when it is empty.
  final String title;
  final VoidCallback onBackToPlan;

  /// Opens the day's next passage, offered while the day has one.
  final VoidCallback onNextReference;

  @override
  ConsumerState<ReadingPlanDayBanner> createState() {
    return _ReadingPlanDayBannerState();
  }
}

class _ReadingPlanDayBannerState extends ConsumerState<ReadingPlanDayBanner> {
  bool _completing = false;

  @override
  Widget build(BuildContext context) {
    final session = widget.session;
    final day = _dayOf(session);
    // A day outside an assignment cannot be checked in.
    final state = day == null
        ? ReadingPlanDayState.closed
        : ref.watch(readingPlanDayStateProvider(day));
    final takesCheckin =
        state == ReadingPlanDayState.open ||
        state == ReadingPlanDayState.unknown;
    final title = widget.title.trim();
    return ReadingPlanSessionBanner(
      title: title.isNotEmpty
          ? title
          : AppLocalizations.of(context)!.mineReadingPlansTitle,
      session: session,
      isCompleted: state == ReadingPlanDayState.completed,
      isCompleting: _completing || state == ReadingPlanDayState.unknown,
      onRetry: state == ReadingPlanDayState.failed ? _retry : null,
      onBackToPlan: widget.onBackToPlan,
      onNextReference: session?.hasNextReference == true
          ? widget.onNextReference
          : null,
      onCompleteDay: day != null && takesCheckin ? () => _complete(day) : null,
    );
  }

  /// Loads the plans again, as the plan detail sheet's retry does.
  void _retry() {
    retryAfterSessionError(ref, activeReadingPlanAssignmentsProvider);
    ref.invalidate(readingPlanHistoryProvider);
  }

  /// The banner then follows the day's state, which the queue or the
  /// refreshed plans move to completed.
  Future<void> _complete(ReadingPlanDayRef day) async {
    if (_completing) {
      return;
    }
    setState(() => _completing = true);
    await checkInReadingPlanDay(
      context: context,
      ref: ref,
      assignmentId: day.assignmentId,
      dayId: day.dayId,
    );
    if (mounted) {
      setState(() => _completing = false);
    }
  }

  static ReadingPlanDayRef? _dayOf(ReadingPlanSessionContext? session) {
    if (session == null || !session.belongsToAssignment) {
      return null;
    }
    return (assignmentId: session.assignmentId!, dayId: session.dayId);
  }
}
