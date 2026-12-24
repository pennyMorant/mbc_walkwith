import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_actions.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_checkin_notice.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_checkin_sync.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_progress.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_providers.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_checkin_queue.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';

void main() {
  late _FakeReadingPlanRepository repository;
  late ProviderContainer container;
  FutureOr<MemberSession?> session;

  setUp(() async {
    SharedPreferences.setMockInitialValues({'external_user_id': 'ext_guest'});
    final preferences = await SharedPreferences.getInstance();
    repository = _FakeReadingPlanRepository();
    session = null;
    container = ProviderContainer.test(
      overrides: [
        memberSessionOverrideWith(() => session),
        sharedPreferencesProvider.overrideWithValue(preferences),
        readingPlanRepositoryProvider.overrideWithValue(repository),
      ],
    );
    // The App keeps the account key loaded from start (the check-in sync
    // listens to it); the queued days follow it without waiting.
    container.listen(localAccountKeyProvider, (_, _) {});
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
      container.read(queuedReadingPlanDaysProvider),
      contains((assignmentId: 'a1', dayId: 'd1')),
    );
    expect(repository.activeListCalls, 1);

    repository.offline = false;
    final flushed = await container
        .read(readingPlanActionsProvider)
        .flushPendingCheckins();
    await container.read(activeReadingPlanAssignmentsProvider.future);

    expect(flushed.sentCount, 1);
    expect(flushed.rejected, isEmpty);
    expect(repository.sentDays, ['a1/d1']);
    expect(queue().pendingEntries(), isEmpty);
    expect(repository.activeListCalls, 2);
  });

  test('flushing an empty queue sends nothing', () async {
    final flushed = await container
        .read(readingPlanActionsProvider)
        .flushPendingCheckins();

    expect(flushed.sentCount, 0);
    expect(flushed.rejected, isEmpty);
    expect(repository.activeListCalls, 1);
  });

  ReadingPlanActions actions() => container.read(readingPlanActionsProvider);
  bool hasNotice() => container.read(readingPlanCheckinRejectionNoticeProvider);
  bool isQueued(String dayId) => container
      .read(queuedReadingPlanDaysProvider)
      .contains((assignmentId: 'a1', dayId: dayId));

  Future<void> queueOffline(String dayId) async {
    repository.offline = true;
    await actions().completeDay(assignmentId: 'a1', dayId: dayId);
    repository.offline = false;
    expect(isQueued(dayId), isTrue);
  }

  /// Signs [member] in, or out with null, and waits for the account key.
  Future<void> switchAccount(MemberSession? member) async {
    session = member;
    container.listen(localAccountKeyProvider, (_, _) {});
    container.invalidate(memberSessionProvider);
    await container.read(memberSessionProvider.future);
    expect(
      await container.read(localAccountKeyProvider.future),
      localAccountKeyFor(member?.member.id),
    );
    // The new account's plans load before the test counts refreshes.
    await container.read(activeReadingPlanAssignmentsProvider.future);
  }

  for (final member in [null, _memberSession]) {
    final who = member == null ? 'a guest' : 'a member';
    test('$who loses a check-in the server rejected for good and is told '
        'once', () async {
      if (member != null) {
        await switchAccount(member);
      }
      await queueOffline('d1');
      final listsBefore = repository.activeListCalls;
      repository.errorsByDayId['d1'] = _apiError(
        404,
        ApiErrorCategory.notFound,
      );

      final flushed = await actions().flushPendingCheckins();
      await container.read(activeReadingPlanAssignmentsProvider.future);

      expect(flushed.sentCount, 0);
      expect(flushed.rejected.map((entry) => entry.dayId), ['d1']);
      expect(isQueued('d1'), isFalse);
      expect(queue().pendingEntries(), isEmpty);
      expect(repository.activeListCalls, listsBefore + 1);
      expect(hasNotice(), isTrue);

      final notices = container.read(
        readingPlanCheckinRejectionsProvider.notifier,
      );
      expect(notices.takeCurrent(), isTrue);
      expect(hasNotice(), isFalse);
      expect(notices.takeCurrent(), isFalse);

      final again = await actions().flushPendingCheckins();
      expect(again.rejected, isEmpty);
      expect(hasNotice(), isFalse);
      expect(repository.attempts['d1'], 1);
    });
  }

  test('a transient failure stays queued without a notice', () async {
    await queueOffline('d1');
    final listsBefore = repository.activeListCalls;
    repository.errorsByDayId['d1'] = _apiError(
      503,
      ApiErrorCategory.externalDependencyFailed,
    );

    final flushed = await actions().flushPendingCheckins();

    expect(flushed.sentCount, 0);
    expect(flushed.rejected, isEmpty);
    expect(isQueued('d1'), isTrue);
    expect(hasNotice(), isFalse);
    expect(repository.activeListCalls, listsBefore);
  });

  test('a mixed batch sends, drops and keeps the right check-ins', () async {
    for (final dayId in ['d1', 'd2', 'd3']) {
      await queueOffline(dayId);
    }
    repository.errorsByDayId['d2'] = _apiError(
      409,
      ApiErrorCategory.stateConflict,
    );
    repository.errorsByDayId['d3'] = _apiError(
      429,
      ApiErrorCategory.rateLimited,
      retryable: true,
    );

    final flushed = await actions().flushPendingCheckins();

    expect(flushed.sentCount, 1);
    expect(flushed.rejected.map((entry) => entry.dayId), ['d2']);
    expect(repository.sentDays, ['a1/d1']);
    expect(isQueued('d1'), isFalse);
    expect(isQueued('d2'), isFalse);
    expect(isQueued('d3'), isTrue);
    expect(hasNotice(), isTrue);
  });

  test(
    'the notice belongs to the account whose check-in was rejected',
    () async {
      await queueOffline('d1');
      repository.errorsByDayId['d1'] = _apiError(
        404,
        ApiErrorCategory.notFound,
      );
      await actions().flushPendingCheckins();
      expect(hasNotice(), isTrue);

      await switchAccount(_memberSession);
      expect(hasNotice(), isFalse);
      expect(
        container
            .read(readingPlanCheckinRejectionsProvider.notifier)
            .takeCurrent(),
        isFalse,
      );

      await switchAccount(null);
      expect(hasNotice(), isTrue);
    },
  );

  test('a loading account neither sees nor clears the guest notice', () async {
    await queueOffline('d1');
    repository.errorsByDayId['d1'] = _apiError(404, ApiErrorCategory.notFound);
    await actions().flushPendingCheckins();
    container.listen(localAccountKeyProvider, (_, _) {});
    final signingIn = Completer<MemberSession?>();
    session = signingIn.future;
    container.invalidate(memberSessionProvider);
    container.invalidate(localAccountKeyProvider);
    await Future<void>.delayed(Duration.zero);

    // The account key is reloading and still holds the previous key.
    final account = container.read(localAccountKeyProvider);
    expect(account.isLoading, isTrue);
    expect(account.value, 'guest');
    expect(hasNotice(), isFalse);
    expect(
      container
          .read(readingPlanCheckinRejectionsProvider.notifier)
          .takeCurrent(),
      isFalse,
    );

    signingIn.complete(null);
    await container.read(localAccountKeyProvider.future);
    expect(hasNotice(), isTrue);
  });

  test(
    'a loading account does not see the previous account\'s queued day',
    () async {
      await queueOffline('d1');
      container.listen(localAccountKeyProvider, (_, _) {});
      final signingIn = Completer<MemberSession?>();
      session = signingIn.future;
      container.invalidate(memberSessionProvider);
      container.invalidate(localAccountKeyProvider);
      await Future<void>.delayed(Duration.zero);

      // The account key is reloading and still holds the guest's key.
      expect(container.read(localAccountKeyProvider).value, 'guest');
      expect(isQueued('d1'), isFalse);

      signingIn.complete(_memberSession);
      await container.read(localAccountKeyProvider.future);
      expect(isQueued('d1'), isFalse);
    },
  );

  test('signing in sends the member\'s queued check-ins once', () async {
    await switchAccount(_memberSession);
    await queueOffline('d1');
    repository.offline = true;
    await switchAccount(null);
    container.read(readingPlanCheckinSyncProvider);
    await _settle();
    expect(repository.attempts['d1'], isNull);

    repository.offline = false;
    await switchAccount(_memberSession);
    await _settle();

    expect(repository.attempts['d1'], 1);
    expect(isQueued('d1'), isFalse);
  });

  test('a day whose response breaks the contract is not queued', () async {
    final listsBefore = repository.activeListCalls;
    repository.errorsByDayId['d1'] = const FormatException(
      'status has an unsupported value.',
    );

    await expectLater(
      actions().completeDay(assignmentId: 'a1', dayId: 'd1'),
      throwsA(isA<FormatException>()),
    );
    await container.read(activeReadingPlanAssignmentsProvider.future);

    expect(isQueued('d1'), isFalse);
    expect(queue().pendingEntries(), isEmpty);
    // The server may have saved the day, so the plans show its state.
    expect(repository.activeListCalls, listsBefore + 1);
  });

  test('a status change refused as out of date refreshes the plans', () async {
    final listsBefore = repository.activeListCalls;
    repository.statusError = const ApiError(
      message: 'Reading plan assignment status transition is invalid.',
      statusCode: 409,
      code: 'reading_plan_assignment_transition_invalid',
      category: ApiErrorCategory.stateConflict,
      retryable: false,
      nextAction: 'refresh',
    );

    await expectLater(
      actions().updateStatus('a1', ReadingPlanAssignmentStatus.paused),
      throwsA(isA<ApiError>()),
    );
    await container.read(activeReadingPlanAssignmentsProvider.future);

    expect(repository.activeListCalls, listsBefore + 1);
  });

  test(
    'a status change that did not reach the server keeps the plans',
    () async {
      final listsBefore = repository.activeListCalls;
      repository.statusError = const ApiError(
        message: 'Network request failed',
        code: 'network_request_failed',
        retryable: true,
      );

      await expectLater(
        actions().updateStatus('a1', ReadingPlanAssignmentStatus.paused),
        throwsA(isA<ApiError>()),
      );
      await _settle();

      expect(repository.activeListCalls, listsBefore);
    },
  );

  test('a day the server rejects for good is not queued', () async {
    final listsBefore = repository.activeListCalls;
    repository.errorsByDayId['d1'] = _apiError(
      409,
      ApiErrorCategory.stateConflict,
    );

    await expectLater(
      actions().completeDay(assignmentId: 'a1', dayId: 'd1'),
      throwsA(isA<ApiError>()),
    );
    await container.read(activeReadingPlanAssignmentsProvider.future);

    expect(isQueued('d1'), isFalse);
    expect(queue().pendingEntries(), isEmpty);
    expect(repository.activeListCalls, listsBefore + 1);
  });
}

Future<void> _settle() async {
  for (var i = 0; i < 20; i += 1) {
    await Future<void>.delayed(Duration.zero);
  }
}

const _memberSession = MemberSession(
  accessToken: 'member-token',
  member: MemberProfile(
    id: 'member-1',
    email: 'member@example.com',
    displayName: 'Member',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);

ApiError _apiError(
  int statusCode,
  ApiErrorCategory category, {
  bool retryable = false,
}) {
  return ApiError(
    message: 'Synthetic ${category.name}',
    statusCode: statusCode,
    category: category,
    retryable: retryable,
  );
}

class _FakeReadingPlanRepository implements ReadingPlanRepository {
  bool offline = false;
  int activeListCalls = 0;
  String? lastExternalUserId;
  final List<String> sentDays = [];
  final Map<String, Object> errorsByDayId = {};
  final Map<String, int> attempts = {};
  Object? statusError;

  @override
  Future<ReadingPlanAssignment> updateAssignmentStatus({
    required String assignmentId,
    required ReadingPlanAssignmentStatus status,
    required ReadingPlanIdentity identity,
  }) async {
    throw statusError ?? UnimplementedError('No status change expected.');
  }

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
    if (offline) {
      // What the API client throws when a request gets no response.
      throw const ApiError(
        message: 'Network request failed',
        code: 'network_request_failed',
        category: ApiErrorCategory.network,
        retryable: true,
      );
    }
    attempts[dayId] = (attempts[dayId] ?? 0) + 1;
    final error = errorsByDayId[dayId];
    if (error != null) {
      throw error;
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
