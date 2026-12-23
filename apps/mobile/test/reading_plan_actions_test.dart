import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/study/application/reading_plan_actions.dart';
import 'package:mbc_walkwith/features/study/data/reading_plan_checkin_queue.dart';
import 'package:mbc_walkwith/features/study/data/reading_plan_repository.dart';
import 'package:mbc_walkwith/features/study/domain/reading_plan.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';

void main() {
  late _FakeReadingPlanRepository repository;
  late ProviderContainer container;

  setUp(() async {
    SharedPreferences.setMockInitialValues({'external_user_id': 'ext_guest'});
    final preferences = await SharedPreferences.getInstance();
    repository = _FakeReadingPlanRepository();
    container = ProviderContainer.test(
      overrides: [
        memberSessionOverride(null),
        sharedPreferencesProvider.overrideWithValue(preferences),
        readingPlanRepositoryProvider.overrideWithValue(repository),
      ],
    );
    container.listen(activeReadingPlanAssignmentsProvider.future, (_, _) {});
    await container.read(activeReadingPlanAssignmentsProvider.future);
  });

  ReadingPlanCheckinQueue queue() =>
      container.read(readingPlanCheckinQueueProvider);

  test('a completed day is sent and refreshes the active plans', () async {
    final result = await container
        .read(readingPlanActionsProvider)
        .completeDay(assignmentId: 'a1', dayId: 'd1');
    await container.read(activeReadingPlanAssignmentsProvider.future);

    expect(result, ReadingPlanDayCheckin.completed);
    expect(repository.sentDays, ['a1/d1']);
    expect(repository.lastExternalUserId, 'ext_guest');
    expect(queue().pendingEntries(), isEmpty);
    expect(repository.activeListCalls, 2);
  });

  test('an unsent day is queued and flushed once the server is back', () async {
    repository.offline = true;
    final result = await container
        .read(readingPlanActionsProvider)
        .completeDay(assignmentId: 'a1', dayId: 'd1');

    expect(result, ReadingPlanDayCheckin.queued);
    expect(
      container
          .read(readingPlanActionsProvider)
          .isDayQueued(assignmentId: 'a1', dayId: 'd1'),
      isTrue,
    );
    expect(repository.activeListCalls, 1);

    repository.offline = false;
    final flushed = await container
        .read(readingPlanActionsProvider)
        .flushPendingCheckins();
    await container.read(activeReadingPlanAssignmentsProvider.future);

    expect(flushed, 1);
    expect(repository.sentDays, ['a1/d1']);
    expect(queue().pendingEntries(), isEmpty);
    expect(repository.activeListCalls, 2);
  });

  test('flushing an empty queue sends nothing', () async {
    final flushed = await container
        .read(readingPlanActionsProvider)
        .flushPendingCheckins();

    expect(flushed, 0);
    expect(repository.activeListCalls, 1);
  });
}

class _FakeReadingPlanRepository implements ReadingPlanRepository {
  bool offline = false;
  int activeListCalls = 0;
  String? lastExternalUserId;
  final List<String> sentDays = [];

  @override
  Future<ReadingPlanAssignmentPage> listMyAssignments(
    ReadingPlanIdentity identity, {
    String scope = 'all',
    int limit = 20,
    String? cursor,
  }) async {
    if (scope == 'active') {
      activeListCalls += 1;
    }
    return const ReadingPlanAssignmentPage(items: []);
  }

  @override
  Future<ReadingPlanDayProgress> updateDayProgress({
    required String assignmentId,
    required String dayId,
    required String status,
    required ReadingPlanIdentity identity,
    String note = '',
  }) async {
    if (offline) {
      throw Exception('offline');
    }
    lastExternalUserId = identity.externalUserId;
    sentDays.add('$assignmentId/$dayId');
    return ReadingPlanDayProgress(
      id: 'progress-$dayId',
      assignmentId: assignmentId,
      dayId: dayId,
      status: status,
      note: note,
      completedAt: DateTime.utc(2026, 1, 1),
      updatedAt: DateTime.utc(2026, 1, 1),
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}
