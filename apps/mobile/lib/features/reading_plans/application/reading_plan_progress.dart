import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/local_account_key.dart';
import '../data/reading_plan_checkin_queue.dart';
import '../domain/reading_plan.dart';
import 'reading_plan_providers.dart';

/// One day of one assignment.
typedef ReadingPlanDayRef = ({String assignmentId, String dayId});

/// The current account's completed days waiting in the offline check-in
/// queue. It follows the queue, so a day queued, sent or dropped shows on
/// every screen at once. Empty until the account is known, and while a
/// sign-in or sign-out still loads the next one.
final queuedReadingPlanDaysProvider =
    NotifierProvider<QueuedReadingPlanDays, Set<ReadingPlanDayRef>>(
      QueuedReadingPlanDays.new,
    );

class QueuedReadingPlanDays extends Notifier<Set<ReadingPlanDayRef>> {
  @override
  Set<ReadingPlanDayRef> build() {
    final accountKey = settledAccountKey(ref.watch(localAccountKeyProvider));
    final queue = ref.watch(readingPlanCheckinQueueProvider);
    final subscription = queue.changes.listen(
      (_) => state = _queuedDays(queue, accountKey),
    );
    ref.onDispose(subscription.cancel);
    return _queuedDays(queue, accountKey);
  }

  static Set<ReadingPlanDayRef> _queuedDays(
    ReadingPlanCheckinQueue queue,
    String? accountKey,
  ) {
    if (accountKey == null) {
      return const {};
    }
    return {
      for (final entry in queue.pendingEntries())
        if (entry.accountKey == accountKey &&
            entry.status == ReadingPlanDayProgressStatus.completed)
          (assignmentId: entry.assignmentId, dayId: entry.dayId),
    };
  }
}

/// A plan's progress as every screen shows it: the days the server has as
/// completed plus the current account's days waiting in the offline queue.
class ReadingPlanEffectiveProgress {
  const ReadingPlanEffectiveProgress._(this._completedDayIds, this._duration);

  final Set<String> _completedDayIds;
  final int _duration;

  int get completedCount => _completedDayIds.length;

  bool isDayCompleted(String dayId) => _completedDayIds.contains(dayId);

  /// Completed days over the plan's length, from 0 to 1.
  double get fraction =>
      _duration <= 0 ? 0 : (completedCount / _duration).clamp(0.0, 1.0);
}

ReadingPlanEffectiveProgress effectiveAssignmentProgress(
  ReadingPlanAssignment assignment,
  Set<ReadingPlanDayRef> queuedDays,
) {
  return ReadingPlanEffectiveProgress._({
    for (final entry in assignment.progress)
      if (entry.isCompleted) entry.dayId,
    for (final day in queuedDays)
      if (day.assignmentId == assignment.id) day.dayId,
  }, assignment.planDurationDays);
}

/// [effectiveAssignmentProgress] for [ReadingPlanAssignment] as loaded by
/// any assignment list or detail; the Study, detail, history and Mine
/// screens all read progress here.
final readingPlanProgressProvider = Provider.autoDispose
    .family<ReadingPlanEffectiveProgress, ReadingPlanAssignment>(
      (ref, assignment) => effectiveAssignmentProgress(
        assignment,
        ref.watch(queuedReadingPlanDaysProvider),
      ),
    );

/// A reading plan day as the Bible reader shows it.
enum ReadingPlanDayState {
  /// The assignments are still loading or reloading, also a reload Riverpod
  /// retries after a failure: neither completed nor open for a check-in yet.
  unknown,

  /// The assignments the day needs failed to load, also when an older list
  /// was kept: the reader offers a retry instead of a check-in.
  failed,

  /// It can be checked in.
  open,
  completed,

  /// The plan no longer takes check-ins (paused, or ended without it).
  closed,
}

/// The state of [day] from the same sources as [readingPlanProgressProvider]:
/// the open assignments, then the history once the plan has left them
/// (checking in its last day completes it), plus the offline queue.
final readingPlanDayStateProvider = Provider.autoDispose
    .family<ReadingPlanDayState, ReadingPlanDayRef>((ref, day) {
      final queued = ref.watch(queuedReadingPlanDaysProvider);
      if (queued.contains(day)) {
        return ReadingPlanDayState.completed;
      }
      final active = ref.watch(activeReadingPlanAssignmentsProvider);
      if (_unsettled(active) case final state?) {
        return state;
      }
      var assignment = _withId(active.requireValue.value, day.assignmentId);
      if (assignment == null) {
        final history = ref.watch(readingPlanHistoryProvider);
        if (_unsettled(history) case final state?) {
          return state;
        }
        assignment = _withId(
          history.requireValue.value.items,
          day.assignmentId,
        );
      }
      if (assignment == null) {
        return ReadingPlanDayState.closed;
      }
      if (assignment.isCompleted ||
          effectiveAssignmentProgress(
            assignment,
            queued,
          ).isDayCompleted(day.dayId)) {
        return ReadingPlanDayState.completed;
      }
      return assignment.isInProgress
          ? ReadingPlanDayState.open
          : ReadingPlanDayState.closed;
    });

/// A plan whose detail sheet is open, and the assignment the sheet has
/// shown for it so far, if any.
typedef ReadingPlanDetailRequest = ({String planId, String? shownAssignmentId});

/// The member's assignment of a plan as its detail sheet shows it: the open
/// one; once the one the sheet showed has left the open assignments
/// (checking in its last day completes the plan), that assignment from the
/// history, as [readingPlanDayStateProvider] finds a day. Loading or failed
/// while the list it needs is; null when the member has none, so the sheet
/// offers to start the plan.
final readingPlanDetailAssignmentProvider = Provider.autoDispose
    .family<AsyncValue<ReadingPlanAssignment?>, ReadingPlanDetailRequest>((
      ref,
      request,
    ) {
      final open = ref
          .watch(activeReadingPlanAssignmentsProvider)
          .whenData((plans) => _assignmentForPlan(plans.value, request.planId));
      final shownId = request.shownAssignmentId;
      if (shownId == null ||
          open.isLoading ||
          open.hasError ||
          open.value != null) {
        return open;
      }
      return ref
          .watch(readingPlanHistoryProvider)
          .whenData((history) => _withId(history.value.items, shownId));
    });

/// [ReadingPlanDayState.unknown] while [list] loads, also while Riverpod
/// retries it (loading that holds the last error);
/// [ReadingPlanDayState.failed] once it failed, even with an older list
/// kept: after the last day is checked in, the history kept from before
/// lacks the plan just completed, and the day would show closed. Null once
/// it loaded.
ReadingPlanDayState? _unsettled(AsyncValue<Object?> list) {
  if (list.isLoading) {
    return ReadingPlanDayState.unknown;
  }
  if (list.hasError) {
    return ReadingPlanDayState.failed;
  }
  return null;
}

ReadingPlanAssignment? _withId(
  List<ReadingPlanAssignment> assignments,
  String assignmentId,
) {
  for (final assignment in assignments) {
    if (assignment.id == assignmentId) {
      return assignment;
    }
  }
  return null;
}

ReadingPlanAssignment? _assignmentForPlan(
  List<ReadingPlanAssignment> assignments,
  String planId,
) {
  for (final assignment in assignments) {
    if (assignment.planId == planId) {
      return assignment;
    }
  }
  return null;
}
