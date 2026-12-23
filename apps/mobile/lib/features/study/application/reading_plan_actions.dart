import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_error.dart';
import '../../../core/identity/current_identity.dart';
import '../../../core/identity/local_account_key.dart';
import '../data/reading_plan_checkin_queue.dart';
import '../data/reading_plan_repository.dart';
import '../domain/reading_plan.dart';
import 'reading_plan_checkin_notice.dart';

final readingPlanActionsProvider = Provider<ReadingPlanActions>(
  (ref) => ReadingPlanActions(ref),
);

enum ReadingPlanDayCheckin {
  /// The server recorded the day as completed.
  completed,

  /// The request failed; the check-in waits in the local queue.
  queued,
}

/// The `nextAction` of a server refusal that means the plans the screen
/// shows are out of date, so trying again cannot succeed.
const readingPlanRefreshAction = 'refresh';

typedef _RunningFlush = ({
  CurrentIdentity identity,
  Future<ReadingPlanCheckinFlushResult> done,
});

/// Reading plan writes for members and guests. Every successful write
/// refreshes the assignment lists shown in Study and Mine, whichever screen
/// started it and whether or not that screen is still open.
class ReadingPlanActions {
  ReadingPlanActions(this._ref);

  final Ref _ref;

  /// The latest queue flush for each account and the identity it sends with.
  /// A later call with the same identity joins it.
  final _flushes = <String, _RunningFlush>{};

  ReadingPlanRepository get _repository =>
      _ref.read(readingPlanRepositoryProvider);

  /// Starts a plan, or restarts one from history.
  Future<void> start(String planId) {
    return _write(() async {
      await _repository.selfAssign(planId, await _identity());
    });
  }

  Future<void> updateStatus(
    String assignmentId,
    ReadingPlanAssignmentStatus status,
  ) {
    return _write(() async {
      await _repository.updateAssignmentStatus(
        assignmentId: assignmentId,
        status: status,
        identity: await _identity(),
      );
    });
  }

  /// Runs [write], then refreshes the assignment lists. When the server
  /// refuses it because what the screen shows is out of date
  /// ([readingPlanRefreshAction], such as pausing a plan that was completed
  /// meanwhile), the lists are refreshed as well and the error goes on to
  /// the screen.
  Future<void> _write(Future<void> Function() write) async {
    try {
      await write();
    } on ApiError catch (error) {
      if (error.nextAction == readingPlanRefreshAction) {
        refreshAssignments();
      }
      rethrow;
    }
    refreshAssignments();
  }

  /// Marks a day completed. When the request cannot be sent, the check-in is
  /// queued for this account and sent by [flushPendingCheckins] later. When
  /// the server rejects it for good, nothing is queued: the plans are
  /// refreshed to the server's state and the error is rethrown. A day the
  /// server already has ([isReadingPlanCheckinAlreadyRecorded]) is completed.
  ///
  /// Only an [ApiError] is the server's answer or a request that did not
  /// reach it. Anything else, such as a response that breaks the contract,
  /// is not "saved offline": nothing is queued, the plans are refreshed in
  /// case the server saved the day, and the error is rethrown for the screen
  /// to show and report.
  Future<ReadingPlanDayCheckin> completeDay({
    required String assignmentId,
    required String dayId,
  }) async {
    final queue = _ref.read(readingPlanCheckinQueueProvider);
    // The account the check-in is queued for and the credentials it is sent
    // with come from the same identity, as in [flushPendingCheckins].
    final identity = await _ref.read(currentIdentityProvider.future);
    final accountKey = identity.accountKey;
    try {
      await _repository.updateDayProgress(
        assignmentId: assignmentId,
        dayId: dayId,
        status: ReadingPlanDayProgressStatus.completed,
        identity: _planIdentity(identity),
      );
    } on ApiError catch (error) {
      if (!isReadingPlanCheckinAlreadyRecorded(
        error,
        ReadingPlanDayProgressStatus.completed,
      )) {
        if (isFinalReadingPlanCheckinRejection(error)) {
          await queue.remove(
            accountKey: accountKey,
            assignmentId: assignmentId,
            dayId: dayId,
          );
          refreshAssignments();
          rethrow;
        }
        await queue.enqueue(
          accountKey: accountKey,
          assignmentId: assignmentId,
          dayId: dayId,
        );
        return ReadingPlanDayCheckin.queued;
      }
    } catch (_) {
      refreshAssignments();
      rethrow;
    }
    await queue.remove(
      accountKey: accountKey,
      assignmentId: assignmentId,
      dayId: dayId,
    );
    refreshAssignments();
    return ReadingPlanDayCheckin.completed;
  }

  /// Sends the current account's queued check-ins. Other accounts'
  /// check-ins wait until they sign in.
  ///
  /// One flush runs per account at a time: a call while one is running (the
  /// App returning to the foreground as the reading plans page opens) joins
  /// it rather than sending the same check-ins again. When the member signed
  /// in again since that flush started, its token may be revoked: the call
  /// waits for it, then sends what it left with the new token.
  ///
  /// Check-ins the server rejected for good leave the queue: the plans are
  /// refreshed so those days show the server's state, and the account gets a
  /// one-time notice ([readingPlanCheckinRejectionNoticeProvider]).
  Future<ReadingPlanCheckinFlushResult> flushPendingCheckins() async {
    // The account and the credentials its check-ins are sent with come from
    // the same identity.
    final identity = await _ref.read(currentIdentityProvider.future);
    final accountKey = identity.accountKey;
    final running = _flushes[accountKey];
    if (running != null && running.identity == identity) {
      return running.done;
    }
    late final Future<ReadingPlanCheckinFlushResult> done;
    done = _flushAfter(running?.done, accountKey, identity).whenComplete(() {
      if (identical(_flushes[accountKey]?.done, done)) {
        _flushes.remove(accountKey);
      }
    });
    _flushes[accountKey] = (identity: identity, done: done);
    return done;
  }

  Future<ReadingPlanCheckinFlushResult> _flushAfter(
    Future<ReadingPlanCheckinFlushResult>? running,
    String accountKey,
    CurrentIdentity identity,
  ) async {
    if (running != null) {
      // Only waiting for it to end: its own callers get its result or error.
      await running.then<void>((_) {}, onError: (Object _) {});
    }
    return _flush(accountKey, _planIdentity(identity));
  }

  Future<ReadingPlanCheckinFlushResult> _flush(
    String accountKey,
    ReadingPlanIdentity identity,
  ) async {
    final queue = _ref.read(readingPlanCheckinQueueProvider);
    if (!queue.pendingEntries().any(
      (entry) => entry.accountKey == accountKey,
    )) {
      return const ReadingPlanCheckinFlushResult();
    }
    final result = await queue.flush(
      accountKey: accountKey,
      repository: _repository,
      identity: identity,
    );
    if (result.rejected.isNotEmpty) {
      _ref
          .read(readingPlanCheckinRejectionsProvider.notifier)
          .report(accountKey);
    }
    if (result.sentCount > 0 || result.rejected.isNotEmpty) {
      refreshAssignments();
    }
    return result;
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

  /// Whether [dayId] is completed locally and waiting in the queue. False
  /// until the current account is known, and while a sign-in or sign-out is
  /// still loading the new account.
  bool isDayQueued({required String assignmentId, required String dayId}) {
    final accountKey = settledAccountKey(_ref.read(localAccountKeyProvider));
    return accountKey != null &&
        _ref
            .read(readingPlanCheckinQueueProvider)
            .isDayPendingCompleted(
              accountKey: accountKey,
              assignmentId: assignmentId,
              dayId: dayId,
            );
  }

  void refreshAssignments() {
    _ref.invalidate(myReadingPlanAssignmentsProvider);
    _ref.invalidate(activeReadingPlanAssignmentsProvider);
    _ref.invalidate(readingPlanHistoryProvider);
  }

  Future<ReadingPlanIdentity> _identity() async {
    return _planIdentity(await _ref.read(currentIdentityProvider.future));
  }

  ReadingPlanIdentity _planIdentity(CurrentIdentity identity) {
    return ReadingPlanIdentity(
      session: identity.session,
      externalUserId: identity.externalUserId,
    );
  }
}
