import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_actions.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_checkin_queue.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';

/// A check-in is queued for one account and only ever sent with that
/// account's credentials, also when the session changes mid-request.
void main() {
  late _RecordingServer server;

  setUp(() async {
    SharedPreferences.setMockInitialValues({'external_user_id': 'ext_guest'});
    server = _RecordingServer();
  });

  Future<ProviderContainer> containerWith(Override sessionOverride) async {
    final container = ProviderContainer.test(
      overrides: [
        sessionOverride,
        sharedPreferencesProvider.overrideWithValue(
          await SharedPreferences.getInstance(),
        ),
        readingPlanRepositoryProvider.overrideWithValue(server),
      ],
    );
    container.listen(localAccountKeyProvider, (_, _) {});
    return container;
  }

  test('a day is queued for the account whose credentials sent it, also when '
      'a sign-in lands during the request', () async {
    final notifier = ControlledMemberSessionNotifier(Future.value(null));
    final container = await containerWith(
      memberSessionProvider.overrideWith(() => notifier),
    );
    expect(await container.read(localAccountKeyProvider.future), 'guest');
    server.offline = true;

    final done = container
        .read(readingPlanActionsProvider)
        .completeDay(assignmentId: 'a1', dayId: 'd1');
    notifier.adopt(_member('token-1'));
    await done;

    final entry = container
        .read(readingPlanCheckinQueueProvider)
        .pendingEntries()
        .single;
    final sentAs = server.tokens.single == null ? 'guest' : 'member:m1';
    expect(entry.accountKey, sentAs);
  });

  test('signing back in during a flush sends what is left with the new '
      'token', () async {
    MemberSession? session = _member('token-1');
    final container = await containerWith(
      memberSessionOverrideWith(() => session),
    );
    Future<void> switchTo(MemberSession? next) async {
      session = next;
      container.invalidate(memberSessionProvider);
      await container.read(localAccountKeyProvider.future);
    }

    await container.read(localAccountKeyProvider.future);
    await container
        .read(readingPlanCheckinQueueProvider)
        .enqueue(accountKey: 'member:m1', assignmentId: 'a1', dayId: 'd1');
    final actions = container.read(readingPlanActionsProvider);
    server.holdToken = 'token-1';
    final first = actions.flushPendingCheckins();
    await _settle();
    expect(server.tokens, ['token-1']);

    // Signed out (token-1 revoked) and back in as the same member.
    await switchTo(null);
    await switchTo(_member('token-2'));
    final second = actions.flushPendingCheckins();
    final joined = actions.flushPendingCheckins();
    await _settle();
    // The new flush waits for the one sending with token-1.
    expect(server.tokens, ['token-1']);
    server.release(const ApiError(message: 'revoked', statusCode: 401));
    final results = await Future.wait([first, second, joined]);

    expect(server.tokens, ['token-1', 'token-2']);
    expect(results.map((result) => result.sentCount), [0, 1, 1]);
    expect(
      container.read(readingPlanCheckinQueueProvider).pendingEntries(),
      isEmpty,
    );
  });
}

Future<void> _settle() async {
  for (var i = 0; i < 30; i += 1) {
    await Future<void>.delayed(Duration.zero);
  }
}

MemberSession _member(String token) => MemberSession(
  accessToken: token,
  member: const MemberProfile(
    id: 'm1',
    email: 'm1@example.com',
    displayName: 'M1',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);

/// Records the token of every day progress request. It fails them while
/// [offline], and holds the one sent with [holdToken] until [release].
class _RecordingServer implements ReadingPlanRepository {
  final tokens = <String?>[];
  bool offline = false;
  String? holdToken;
  Completer<void>? _held;

  void release(Object error) => _held!.completeError(error);

  @override
  Future<ReadingPlanAssignmentPage> listMyAssignments(
    ReadingPlanIdentity identity, {
    ReadingPlanAssignmentScope scope = ReadingPlanAssignmentScope.all,
    int limit = 20,
    String? cursor,
  }) async => const ReadingPlanAssignmentPage(items: []);

  @override
  Future<ReadingPlanDayProgress> updateDayProgress({
    required String assignmentId,
    required String dayId,
    required ReadingPlanDayProgressStatus status,
    required ReadingPlanIdentity identity,
    String note = '',
  }) async {
    tokens.add(identity.accessToken);
    if (offline) {
      throw const ApiError(
        message: 'Network request failed',
        code: 'network_request_failed',
        category: ApiErrorCategory.network,
        retryable: true,
      );
    }
    if (identity.accessToken == holdToken) {
      await (_held = Completer<void>()).future;
    }
    return ReadingPlanDayProgress(
      id: 'p-$dayId',
      assignmentId: assignmentId,
      dayId: dayId,
      status: status,
      note: note,
      completedAt: DateTime.utc(2026),
      updatedAt: DateTime.utc(2026),
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}
