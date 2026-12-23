import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/external_user_identity_repository.dart';
import '../../member_auth/data/member_session_repository.dart';
import '../data/reading_plan_checkin_queue.dart';
import '../data/reading_plan_repository.dart';
import '../domain/reading_plan.dart';

final readingPlanActionsProvider = Provider<ReadingPlanActions>(
  (ref) => ReadingPlanActions(ref),
);

enum ReadingPlanDayCheckin {
  /// The server recorded the day as completed.
  completed,

  /// The request failed; the check-in waits in the local queue.
  queued,
}

/// Reading plan writes for members and guests. Every successful write
/// refreshes the assignment lists shown in Study and Mine, whichever screen
/// started it and whether or not that screen is still open.
class ReadingPlanActions {
  const ReadingPlanActions(this._ref);

  final Ref _ref;

  ReadingPlanRepository get _repository =>
      _ref.read(readingPlanRepositoryProvider);

  /// Starts a plan, or restarts one from history.
  Future<void> start(String planId) async {
    await _repository.selfAssign(planId, await _identity());
    refreshAssignments();
  }

  Future<void> updateStatus(String assignmentId, String status) async {
    await _repository.updateAssignmentStatus(
      assignmentId: assignmentId,
      status: status,
      identity: await _identity(),
    );
    refreshAssignments();
  }

  /// Marks a day completed. When the request cannot be sent, the check-in is
  /// queued and sent by [flushPendingCheckins] later.
  Future<ReadingPlanDayCheckin> completeDay({
    required String assignmentId,
    required String dayId,
  }) async {
    final queue = _ref.read(readingPlanCheckinQueueProvider);
    try {
      await _repository.updateDayProgress(
        assignmentId: assignmentId,
        dayId: dayId,
        status: 'completed',
        identity: await _identity(),
      );
    } catch (_) {
      await queue.enqueue(assignmentId: assignmentId, dayId: dayId);
      return ReadingPlanDayCheckin.queued;
    }
    await queue.remove(assignmentId, dayId);
    refreshAssignments();
    return ReadingPlanDayCheckin.completed;
  }

  /// Sends queued check-ins and returns how many the server accepted.
  Future<int> flushPendingCheckins() async {
    final queue = _ref.read(readingPlanCheckinQueueProvider);
    if (queue.pendingEntries().isEmpty) {
      return 0;
    }
    final flushed = await queue.flush(
      repository: _repository,
      identity: await _identity(),
    );
    if (flushed > 0) {
      refreshAssignments();
    }
    return flushed;
  }

  Future<ReadingPlanAssignmentPage> loadHistoryPage({
    required String cursor,
    required int limit,
  }) async {
    return _repository.listMyAssignments(
      await _identity(),
      scope: 'history',
      limit: limit,
      cursor: cursor,
    );
  }

  void refreshAssignments() {
    _ref.invalidate(myReadingPlanAssignmentsProvider);
    _ref.invalidate(activeReadingPlanAssignmentsProvider);
    _ref.invalidate(readingPlanHistoryProvider);
  }

  Future<ReadingPlanIdentity> _identity() async {
    final session = await _ref.read(memberSessionProvider.future);
    final externalUserId = await _ref.read(externalUserIdProvider.future);
    return ReadingPlanIdentity(
      session: session,
      externalUserId: externalUserId,
    );
  }
}
