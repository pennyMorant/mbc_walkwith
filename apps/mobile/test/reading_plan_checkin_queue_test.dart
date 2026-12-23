import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/study/data/reading_plan_checkin_queue.dart';
import 'package:mbc_walkwith/features/study/data/reading_plan_repository_contract.dart';
import 'package:mbc_walkwith/features/study/domain/reading_plan.dart';
import 'package:mbc_walkwith/features/study/domain/reading_plan_session.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _FakeReadingPlanRepo implements ReadingPlanRepository {
  _FakeReadingPlanRepo({this.failDayIds = const <String>{}});

  final Set<String> failDayIds;
  final List<String> syncedKeys = <String>[];

  @override
  Future<ReadingPlanDayProgress> updateDayProgress({
    required String assignmentId,
    required String dayId,
    required String status,
    required ReadingPlanIdentity identity,
    String note = '',
  }) async {
    if (failDayIds.contains(dayId)) {
      throw Exception('offline');
    }
    syncedKeys.add('$assignmentId::$dayId::$status');
    return ReadingPlanDayProgress(
      id: 'prog-$dayId',
      assignmentId: assignmentId,
      dayId: dayId,
      status: status,
      note: note,
      completedAt: DateTime.now().toUtc(),
      updatedAt: DateTime.now().toUtc(),
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  test('enqueues offline check-ins, deduplicates, and flushes partial/full', () async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    final queue = ReadingPlanCheckinQueue(preferences: prefs);

    await queue.enqueue(assignmentId: 'a1', dayId: 'd1');
    await queue.enqueue(assignmentId: 'a1', dayId: 'd1');
    await queue.enqueue(assignmentId: 'a1', dayId: 'd2');

    expect(queue.pendingEntries().length, 2);
    expect(queue.isDayPendingCompleted('a1', 'd1'), isTrue);
    expect(queue.isDayPendingCompleted('a1', 'd2'), isTrue);

    final partialRepo = _FakeReadingPlanRepo(failDayIds: const {'d2'});
    const identity = ReadingPlanIdentity(session: null, externalUserId: 'u1');
    final firstFlush = await queue.flush(
      repository: partialRepo,
      identity: identity,
    );
    expect(firstFlush, 1);
    expect(queue.pendingEntries().length, 1);
    expect(queue.isDayPendingCompleted('a1', 'd1'), isFalse);
    expect(queue.isDayPendingCompleted('a1', 'd2'), isTrue);

    final okRepo = _FakeReadingPlanRepo();
    final secondFlush = await queue.flush(repository: okRepo, identity: identity);
    expect(secondFlush, 1);
    expect(queue.pendingEntries(), isEmpty);
  });

  test('ReadingPlanSessionContext navigates multi-reference day accurately', () {
    const ref1 = ScriptureReference(
      bookId: 'gen',
      chapter: 1,
      startVerse: 1,
      endVerse: 31,
      referenceLabel: '创 1',
    );
    const ref2 = ScriptureReference(
      bookId: 'gen',
      chapter: 2,
      startVerse: 1,
      endVerse: 25,
      referenceLabel: '创 2',
    );
    const session = ReadingPlanSessionContext(
      planId: 'p1',
      planTitle: '创世记 7 天',
      assignmentId: 'a1',
      dayId: 'd1',
      dayNumber: 1,
      references: [ref1, ref2],
    );

    expect(session.currentReference, ref1);
    expect(session.hasNextReference, isTrue);
    expect(session.nextReference, ref2);
    expect(session.canCompleteDay, isTrue);

    final step2 = session.copyWith(currentIndex: 1);
    expect(step2.currentReference, ref2);
    expect(step2.hasNextReference, isFalse);
    expect(step2.hasPreviousReference, isTrue);

    final done = step2.copyWith(isDayCompleted: true);
    expect(done.canCompleteDay, isFalse);
  });
}
