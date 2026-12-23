import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/study/application/reading_plan_actions.dart';
import 'package:mbc_walkwith/features/study/data/reading_plan_checkin_queue.dart';
import 'package:mbc_walkwith/features/study/data/reading_plan_repository.dart';
import 'package:mbc_walkwith/features/study/domain/reading_plan.dart';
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
}

MemberSession _member(String token) => MemberSession(
  accessToken: token,
  member: const MemberProfile(
    id: 'm1',
    email: 'm1@example.com',
    displayName: 'M1',
    roles: ['member'],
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
    String scope = 'all',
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
        category: 'network',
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
