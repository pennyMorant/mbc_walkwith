import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_checkin_queue.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_repository_contract.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan_session.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _FakeReadingPlanRepo implements ReadingPlanRepository {
  _FakeReadingPlanRepo({
    this.failDayIds = const <String>{},
    this.errorsByDayId = const <String, Object>{},
    this.onSend,
  });

  final Set<String> failDayIds;
  final Map<String, Object> errorsByDayId;
  final Future<void> Function()? onSend;
  final List<String> syncedKeys = <String>[];

  @override
  Future<ReadingPlanDayProgress> updateDayProgress({
    required String assignmentId,
    required String dayId,
    required ReadingPlanDayProgressStatus status,
    required ReadingPlanIdentity identity,
    String note = '',
  }) async {
    await onSend?.call();
    if (failDayIds.contains(dayId)) {
      throw _offline;
    }
    final error = errorsByDayId[dayId];
    if (error is FormatException) {
      // A new error per response, as a parser throws: the reporter counts
      // the same object thrown twice as one failure.
      throw FormatException(error.message);
    }
    if (error != null) {
      throw error;
    }
    syncedKeys.add('$assignmentId::$dayId::${status.name}');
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
  test(
    'enqueues offline check-ins, deduplicates, and flushes partial/full',
    () async {
      SharedPreferences.setMockInitialValues({});
      final prefs = await SharedPreferences.getInstance();
      final queue = _queue(prefs);

      await queue.enqueue(accountKey: 'guest', assignmentId: 'a1', dayId: 'd1');
      await queue.enqueue(accountKey: 'guest', assignmentId: 'a1', dayId: 'd1');
      await queue.enqueue(accountKey: 'guest', assignmentId: 'a1', dayId: 'd2');

      expect(queue.pendingEntries().length, 2);
      expect(_pending(queue, 'guest', 'd1'), isTrue);
      expect(_pending(queue, 'guest', 'd2'), isTrue);

      final partialRepo = _FakeReadingPlanRepo(failDayIds: const {'d2'});
      final firstFlush = await queue.flush(
        accountKey: 'guest',
        repository: partialRepo,
        identity: _guestIdentity,
      );
      expect(firstFlush.sentCount, 1);
      expect(firstFlush.rejected, isEmpty);
      expect(queue.pendingEntries().length, 1);
      expect(_pending(queue, 'guest', 'd1'), isFalse);
      expect(_pending(queue, 'guest', 'd2'), isTrue);

      final okRepo = _FakeReadingPlanRepo();
      final secondFlush = await queue.flush(
        accountKey: 'guest',
        repository: okRepo,
        identity: _guestIdentity,
      );
      expect(secondFlush.sentCount, 1);
      expect(queue.pendingEntries(), isEmpty);
    },
  );

  test('only sends the check-ins of the account that queued them', () async {
    SharedPreferences.setMockInitialValues({});
    final queue = _queue(await SharedPreferences.getInstance());
    await queue.enqueue(
      accountKey: 'member:a',
      assignmentId: 'a1',
      dayId: 'd1',
    );
    await queue.enqueue(
      accountKey: 'member:b',
      assignmentId: 'b1',
      dayId: 'd1',
    );

    final repository = _FakeReadingPlanRepo();
    final sent = await queue.flush(
      accountKey: 'member:b',
      repository: repository,
      identity: _guestIdentity,
    );

    expect(sent.sentCount, 1);
    expect(repository.syncedKeys, ['b1::d1::completed']);
    expect(_pending(queue, 'member:a', 'd1', assignmentId: 'a1'), isTrue);
    expect(_pending(queue, 'member:b', 'd1', assignmentId: 'b1'), isFalse);
    expect(_pending(queue, 'member:b', 'd1', assignmentId: 'a1'), isFalse);
  });

  test('keeps a check-in queued while a flush is running', () async {
    SharedPreferences.setMockInitialValues({});
    final queue = _queue(await SharedPreferences.getInstance());
    await queue.enqueue(accountKey: 'guest', assignmentId: 'a1', dayId: 'd1');
    final repository = _FakeReadingPlanRepo(
      onSend: () =>
          queue.enqueue(accountKey: 'guest', assignmentId: 'a1', dayId: 'd2'),
    );

    await queue.flush(
      accountKey: 'guest',
      repository: repository,
      identity: _guestIdentity,
    );

    expect(_pending(queue, 'guest', 'd1'), isFalse);
    expect(_pending(queue, 'guest', 'd2'), isTrue);
  });

  test('stores the contract wire name of the day status', () async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    final queue = _queue(prefs);

    await queue.enqueue(accountKey: 'guest', assignmentId: 'a1', dayId: 'd1');

    final stored = jsonDecode(
      prefs.getString(ReadingPlanCheckinQueue.storageKey)!,
    );
    expect((stored as List).single, containsPair('status', 'completed'));
    expect(
      queue.pendingEntries().single.status,
      ReadingPlanDayProgressStatus.completed,
    );
  });

  test('drops only stored entries without a contract day status', () async {
    final valid = {
      'accountKey': 'guest',
      'assignmentId': 'a1',
      'dayId': 'kept',
      'status': 'completed',
      'note': '',
      'queuedAt': '2026-01-01T00:00:00.000Z',
    };
    SharedPreferences.setMockInitialValues({
      ReadingPlanCheckinQueue.storageKey: jsonEncode([
        valid,
        for (final status in ['done', 'COMPLETED', '', null, 1])
          {...valid, 'dayId': 'bad-$status', 'status': status},
        {...valid, 'dayId': 'missing'}..remove('status'),
      ]),
    });
    final queue = _queue(await SharedPreferences.getInstance());

    expect(queue.pendingEntries().map((entry) => entry.dayId), ['kept']);
    expect(_pending(queue, 'guest', 'kept'), isTrue);
  });

  test('needs the SharedPreferences set up at startup', () {
    final container = ProviderContainer.test();

    expect(
      () => container.read(readingPlanCheckinQueueProvider),
      throwsA(
        isA<ProviderException>().having(
          (error) => error.toString(),
          'message',
          contains('SharedPreferences must be overridden'),
        ),
      ),
    );
  });

  group('a flush with mixed results', () {
    for (final accountKey in ['guest', 'member:m1']) {
      test('drops only final rejections for $accountKey', () async {
        SharedPreferences.setMockInitialValues({});
        final queue = _queue(await SharedPreferences.getInstance());
        for (final dayId in ['sent', 'gone', 'closed', 'offline', 'down']) {
          await queue.enqueue(
            accountKey: accountKey,
            assignmentId: 'a1',
            dayId: dayId,
          );
        }
        final repository = _FakeReadingPlanRepo(
          failDayIds: const {'offline'},
          errorsByDayId: {
            'gone': _apiError(404, ApiErrorCategory.notFound),
            'closed': _apiError(409, ApiErrorCategory.stateConflict),
            'down': _apiError(503, ApiErrorCategory.externalDependencyFailed),
          },
        );

        final result = await queue.flush(
          accountKey: accountKey,
          repository: repository,
          identity: _guestIdentity,
        );

        expect(result.sentCount, 1);
        expect(result.rejected.map((entry) => entry.dayId), ['gone', 'closed']);
        expect(
          queue.pendingEntries().map((entry) => entry.dayId),
          unorderedEquals(['offline', 'down']),
        );
        expect(_pending(queue, accountKey, 'gone'), isFalse);
        expect(_pending(queue, accountKey, 'closed'), isFalse);
        expect(_pending(queue, accountKey, 'offline'), isTrue);
        expect(_pending(queue, accountKey, 'down'), isTrue);
      });
    }
  });

  test(
    'keeps and reports a check-in whose response breaks the contract',
    () async {
      SharedPreferences.setMockInitialValues({});
      final reporter = LocalAppErrorReporter(logToConsole: false);
      final queue = _queue(await SharedPreferences.getInstance(), reporter);
      for (final dayId in ['malformed', 'offline']) {
        await queue.enqueue(
          accountKey: 'guest',
          assignmentId: 'a1',
          dayId: dayId,
        );
      }
      final repository = _FakeReadingPlanRepo(
        failDayIds: const {'offline'},
        errorsByDayId: {
          'malformed': const FormatException(
            'status has an unsupported value.',
          ),
        },
      );

      for (var attempt = 1; attempt <= 2; attempt++) {
        final result = await queue.flush(
          accountKey: 'guest',
          repository: repository,
          identity: _guestIdentity,
        );

        expect(result.sentCount, 0);
        expect(result.rejected, isEmpty);
        expect(
          queue.pendingEntries().map((entry) => entry.dayId),
          unorderedEquals(['malformed', 'offline']),
        );
        // Each send of the broken response is reported; the network is not.
        expect(reporter.recentReports, hasLength(attempt));
        expect(
          reporter.recentReports.last.context,
          'sending a queued reading plan check-in',
        );
        expect(reporter.recentReports.last.errorType, 'FormatException');
      }
    },
  );

  group('isFinalReadingPlanCheckinRejection', () {
    final finalRejections = <String, Object>{
      'assignment not found': _apiError(
        404,
        ApiErrorCategory.notFound,
        code: 'reading_plan_assignment_not_found',
      ),
      'day not found': _apiError(
        404,
        ApiErrorCategory.notFound,
        code: 'reading_plan_day_not_found',
      ),
      'invalid request': _apiError(400, ApiErrorCategory.validationError),
      'permission denied': _apiError(403, ApiErrorCategory.permissionDenied),
      'progress closed': _apiError(
        409,
        ApiErrorCategory.stateConflict,
        code: 'reading_plan_progress_closed',
      ),
    };
    final transientFailures = <String, Object>{
      'no response': const ApiError(
        message: 'Network request failed',
        category: ApiErrorCategory.network,
        retryable: true,
      ),
      'server error': _apiError(500, ApiErrorCategory.internalError),
      'unavailable': _apiError(503, ApiErrorCategory.externalDependencyFailed),
      'timeout': _apiError(408, ApiErrorCategory.unknown),
      'rate limited': _apiError(
        429,
        ApiErrorCategory.rateLimited,
        retryable: true,
      ),
      'conflict marked retryable': _apiError(
        409,
        ApiErrorCategory.stateConflict,
        retryable: true,
      ),
      'expired sign-in': _apiError(
        401,
        ApiErrorCategory.authenticationRequired,
      ),
      'request without identity': _apiError(
        400,
        ApiErrorCategory.validationError,
        code: 'reading_plan_user_required',
      ),
      'not an ApiError': Exception('offline'),
      'a format error': const FormatException('bad progress'),
    };

    for (final entry in finalRejections.entries) {
      test('treats ${entry.key} as final', () {
        expect(isFinalReadingPlanCheckinRejection(entry.value), isTrue);
      });
    }
    for (final entry in transientFailures.entries) {
      test('keeps ${entry.key} queued', () {
        expect(isFinalReadingPlanCheckinRejection(entry.value), isFalse);
      });
    }
  });

  group('isReadingPlanCheckinAlreadyRecorded', () {
    ApiError progressClosed(String assignmentStatus) => ApiError(
      message: 'Reading plan progress is not open for updates.',
      statusCode: 409,
      category: ApiErrorCategory.stateConflict,
      code: 'reading_plan_progress_closed',
      retryable: false,
      evidence: {
        'planStatus': 'published',
        'assignmentStatus': assignmentStatus,
      },
    );
    const completed = ReadingPlanDayProgressStatus.completed;

    test('a completed day sent to a completed assignment', () {
      expect(
        isReadingPlanCheckinAlreadyRecorded(
          progressClosed('completed'),
          completed,
        ),
        isTrue,
      );
    });

    final notRecorded = <String, (Object, ReadingPlanDayProgressStatus)>{
      'a paused assignment': (progressClosed('paused'), completed),
      'an abandoned assignment': (progressClosed('abandoned'), completed),
      'a day marked missed': (
        progressClosed('completed'),
        ReadingPlanDayProgressStatus.missed,
      ),
      'a conflict without the assignment status': (
        _apiError(
          409,
          ApiErrorCategory.stateConflict,
          code: 'reading_plan_progress_closed',
        ),
        completed,
      ),
      'another conflict': (
        _apiError(
          409,
          ApiErrorCategory.stateConflict,
          code: 'reading_plan_transition_invalid',
        ),
        completed,
      ),
      'not an ApiError': (Exception('offline'), completed),
    };
    for (final entry in notRecorded.entries) {
      test('not for ${entry.key}', () {
        final (error, status) = entry.value;
        expect(isReadingPlanCheckinAlreadyRecorded(error, status), isFalse);
      });
    }
  });

  test(
    'ReadingPlanSessionContext navigates multi-reference day accurately',
    () {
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
      expect(session.belongsToAssignment, isTrue);

      final step2 = session.copyWith(currentIndex: 1);
      expect(step2.currentReference, ref2);
      expect(step2.hasNextReference, isFalse);
      expect(step2.hasPreviousReference, isTrue);
      expect(step2.belongsToAssignment, isTrue);
    },
  );
}

const _guestIdentity = ReadingPlanIdentity(session: null, externalUserId: 'u1');

/// What the API client throws when a request gets no response.
const _offline = ApiError(
  message: 'Network request failed',
  code: 'network_request_failed',
  category: ApiErrorCategory.network,
  retryable: true,
);

ReadingPlanCheckinQueue _queue(
  SharedPreferences preferences, [
  AppErrorReporter? errorReporter,
]) {
  return ReadingPlanCheckinQueue(
    preferences: preferences,
    errorReporter: errorReporter ?? LocalAppErrorReporter(logToConsole: false),
  );
}

ApiError _apiError(
  int statusCode,
  ApiErrorCategory category, {
  String? code,
  bool retryable = false,
}) {
  return ApiError(
    message: 'Synthetic ${category.name}',
    statusCode: statusCode,
    category: category,
    code: code,
    retryable: retryable,
  );
}

bool _pending(
  ReadingPlanCheckinQueue queue,
  String accountKey,
  String dayId, {
  String assignmentId = 'a1',
}) {
  return queue.pendingEntries().any(
    (entry) =>
        entry.accountKey == accountKey &&
        entry.assignmentId == assignmentId &&
        entry.dayId == dayId &&
        entry.status == ReadingPlanDayProgressStatus.completed,
  );
}
