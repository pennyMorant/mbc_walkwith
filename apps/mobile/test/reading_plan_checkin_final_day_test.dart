import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_actions.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_checkin_notice.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_checkin_sync.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_providers.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_checkin_queue.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';

/// The final day of a plan, and sends of the same queued check-in that
/// overlap. The fake server behaves like the backend: recording the last day
/// completes the assignment, and any later progress write to it is
/// `409 reading_plan_progress_closed`.
void main() {
  late _PlanServer server;
  late ProviderContainer container;

  setUp(() async {
    SharedPreferences.setMockInitialValues({'external_user_id': 'ext_guest'});
    final preferences = await SharedPreferences.getInstance();
    server = _PlanServer(days: {'d1', 'd2'});
    container = ProviderContainer.test(
      overrides: [
        memberSessionOverride(null),
        sharedPreferencesProvider.overrideWithValue(preferences),
        readingPlanRepositoryProvider.overrideWithValue(server),
      ],
    );
    container.listen(activeReadingPlanAssignmentsProvider.future, (_, _) {});
    await container.read(activeReadingPlanAssignmentsProvider.future);
    // The notice shows once the account is known, as on the plans page.
    expect(await container.read(localAccountKeyProvider.future), 'guest');
  });

  ReadingPlanActions actions() => container.read(readingPlanActionsProvider);
  ReadingPlanCheckinQueue queue() =>
      container.read(readingPlanCheckinQueueProvider);
  bool hasNotice() => container.read(readingPlanCheckinRejectionNoticeProvider);

  Future<void> queueDay(String dayId) {
    return queue().enqueue(
      accountKey: 'guest',
      assignmentId: 'a1',
      dayId: dayId,
    );
  }

  test('sends started together send a queued day once', () async {
    await queueDay('d1');
    server.holdSends = Completer<void>();

    // The App returns to the foreground as the reading plans page opens.
    final fromResume = container
        .read(readingPlanCheckinSyncProvider)
        .sendQueued();
    final fromPage = container
        .read(readingPlanCheckinSenderProvider)
        .sendQueued();
    final direct = actions().flushPendingCheckins();
    await pumpEventQueue();
    server.holdSends!.complete();
    await Future.wait([fromResume, fromPage]);
    final result = await direct;

    expect(server.sends, ['d1']);
    expect(result.sentCount, 1);
    expect(queue().pendingEntries(), isEmpty);
    expect(hasNotice(), isFalse);
  });

  test('a later send after the first finished sends again', () async {
    await queueDay('d1');
    await actions().flushPendingCheckins();
    await queueDay('d2');
    await actions().flushPendingCheckins();

    expect(server.sends, ['d1', 'd2']);
  });

  test('the final day sent twice at once completes without a notice', () async {
    await queueDay('d1');
    await queueDay('d2');
    server.holdSends = Completer<void>();

    final first = actions().flushPendingCheckins();
    final second = actions().flushPendingCheckins();
    await pumpEventQueue();
    server.holdSends!.complete();
    final results = await Future.wait([first, second]);

    expect(server.assignmentCompleted, isTrue);
    expect(results.map((result) => result.rejected), [isEmpty, isEmpty]);
    expect(queue().pendingEntries(), isEmpty);
    expect(hasNotice(), isFalse);
  });

  test('a final day whose response was lost completes on the next send '
      'without a notice', () async {
    await actions().completeDay(assignmentId: 'a1', dayId: 'd1');
    server.loseNextResponse = true;
    final checkin = await actions().completeDay(
      assignmentId: 'a1',
      dayId: 'd2',
    );
    expect(checkin, ReadingPlanDayCheckin.queued);
    expect(server.assignmentCompleted, isTrue);
    final listsBefore = server.activeListCalls;

    final flushed = await actions().flushPendingCheckins();
    await container.read(activeReadingPlanAssignmentsProvider.future);

    expect(server.sends, ['d1', 'd2', 'd2']);
    expect(flushed.sentCount, 1);
    expect(flushed.rejected, isEmpty);
    expect(queue().pendingEntries(), isEmpty);
    expect(hasNotice(), isFalse);
    // The plans refresh, so the day shows the server's completed state.
    expect(server.activeListCalls, listsBefore + 1);
  });

  test(
    'completing a day of a completed assignment counts as completed',
    () async {
      server
        ..days = {'d1'}
        ..assignmentCompleted = true;

      final checkin = await actions().completeDay(
        assignmentId: 'a1',
        dayId: 'd1',
      );

      expect(checkin, ReadingPlanDayCheckin.completed);
      expect(queue().pendingEntries(), isEmpty);
    },
  );

  for (final closed in [
    (assignment: 'paused', plan: 'published'),
    (assignment: 'abandoned', plan: 'published'),
    (assignment: 'active', plan: 'paused'),
    (assignment: 'active', plan: 'archived'),
  ]) {
    test('a check-in to a ${closed.assignment} assignment of a '
        '${closed.plan} plan is still rejected with a notice', () async {
      await queueDay('d1');
      server.closedBy = closed;

      final flushed = await actions().flushPendingCheckins();

      expect(flushed.rejected.map((entry) => entry.dayId), ['d1']);
      expect(queue().pendingEntries(), isEmpty);
      expect(hasNotice(), isTrue);
    });
  }

  test(
    'a day marked missed on a completed assignment is still rejected',
    () async {
      await queue().enqueue(
        accountKey: 'guest',
        assignmentId: 'a1',
        dayId: 'd1',
        status: ReadingPlanDayProgressStatus.missed,
      );
      server.assignmentCompleted = true;

      final flushed = await actions().flushPendingCheckins();

      expect(flushed.rejected.map((entry) => entry.dayId), ['d1']);
      expect(hasNotice(), isTrue);
    },
  );
}

class _PlanServer implements ReadingPlanRepository {
  _PlanServer({required this.days});

  Set<String> days;
  final completedDays = <String>{};
  final sends = <String>[];
  bool assignmentCompleted = false;
  ({String assignment, String plan})? closedBy;
  int activeListCalls = 0;

  /// Holds every send until completed, so sends can overlap.
  Completer<void>? holdSends;

  /// Saves the next send, then fails as a connection lost before the
  /// response arrived.
  bool loseNextResponse = false;

  @override
  Future<ReadingPlanAssignmentPage> listMyAssignments(
    ReadingPlanIdentity identity, {
    ReadingPlanAssignmentScope scope = ReadingPlanAssignmentScope.all,
    int limit = 20,
    String? cursor,
  }) async {
    if (scope == ReadingPlanAssignmentScope.active) {
      activeListCalls += 1;
    }
    return const ReadingPlanAssignmentPage(items: []);
  }

  @override
  Future<ReadingPlanDayProgress> updateDayProgress({
    required String assignmentId,
    required String dayId,
    required ReadingPlanDayProgressStatus status,
    required ReadingPlanIdentity identity,
    String note = '',
  }) async {
    sends.add(dayId);
    await holdSends?.future;
    final closed =
        closedBy ??
        (assignmentCompleted
            ? (assignment: 'completed', plan: 'published')
            : null);
    if (closed != null) {
      throw ApiError(
        message: 'Reading plan progress is not open for updates.',
        statusCode: 409,
        code: 'reading_plan_progress_closed',
        category: ApiErrorCategory.stateConflict,
        retryable: false,
        evidence: {
          'requestId': 'req-1',
          'planId': 'p1',
          'assignmentId': assignmentId,
          'planStatus': closed.plan,
          'assignmentStatus': closed.assignment,
        },
      );
    }
    if (status == ReadingPlanDayProgressStatus.completed) {
      completedDays.add(dayId);
    }
    assignmentCompleted = completedDays.containsAll(days);
    if (loseNextResponse) {
      loseNextResponse = false;
      throw const ApiError(
        message: 'Connection closed before full header was received',
        code: 'network_request_failed',
        category: ApiErrorCategory.network,
        retryable: true,
      );
    }
    return ReadingPlanDayProgress(
      id: 'progress-$dayId',
      assignmentId: assignmentId,
      dayId: dayId,
      status: status,
      note: note,
      completedAt: DateTime.utc(2027, 1, 1),
      updatedAt: DateTime.utc(2027, 1, 1),
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}
