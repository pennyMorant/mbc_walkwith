import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/notifications/application/notification_inbox_provider.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_inbox_repository.dart';
import 'package:mbc_walkwith/features/notifications/domain/push_notification_inbox_item.dart';
import 'package:mbc_walkwith/features/notifications/domain/notification_type.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_repository.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('preserves remote inbox across mutation and refresh failures', () async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    final remote = _FakePushNotificationRepository();
    final container = ProviderContainer.test(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(preferences),
        memberSessionOverride(_memberSession),
        pushNotificationRepositoryProvider.overrideWithValue(remote),
      ],
    );
    addTearDown(container.dispose);
    final notifier = container.read(notificationInboxProvider.notifier);

    await _waitFor(
      () => container.read(notificationInboxProvider).items.isNotEmpty,
    );
    expect(container.read(notificationInboxProvider).isRemote, isTrue);
    expect(
      container.read(notificationInboxProvider).items.single.id,
      'remote-1',
    );

    remote.failMarkRead = true;
    await notifier.markRead('remote-1');
    final afterMutationFailure = container.read(notificationInboxProvider);
    expect(afterMutationFailure.isRemote, isTrue);
    expect(afterMutationFailure.items.single.id, 'remote-1');
    expect(afterMutationFailure.items.single.isRead, isFalse);
    expect(afterMutationFailure.lastError, isNotNull);

    remote.failList = true;
    await notifier.refresh();
    final afterRefreshFailure = container.read(notificationInboxProvider);
    expect(afterRefreshFailure.isRemote, isTrue);
    expect(afterRefreshFailure.items.single.id, 'remote-1');
    expect(afterRefreshFailure.lastError, isNotNull);
  });

  test('shows the member\'s local pushes when the first backend sync fails, '
      'until a sync succeeds', () async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    final remote = _FakePushNotificationRepository()..failList = true;
    final container = ProviderContainer.test(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(preferences),
        memberSessionOverride(_memberSession),
        pushNotificationRepositoryProvider.overrideWithValue(remote),
      ],
    );
    final local = container.read(pushNotificationInboxRepositoryProvider);
    await local.saveRegistrationOwner('member:member-1');
    await local.recordRemoteMessage(
      RemoteMessage(
        messageId: 'member-local-push',
        sentTime: DateTime.utc(2026, 7, 14, 12),
        notification: const RemoteNotification(
          title: 'Members update',
          body: 'A synthetic members-only update.',
        ),
        data: const {
          'type': 'life_post_published',
          'recipientAccount': 'member:member-1',
        },
      ),
    );
    container.listen(notificationInboxProvider, (_, _) {});

    await _waitFor(
      () => container.read(notificationInboxProvider).lastError != null,
    );
    final fallback = container.read(notificationInboxProvider);
    expect(fallback.isRemote, isFalse);
    expect(fallback.isSyncing, isFalse);
    expect(fallback.readOnly, isTrue);
    expect(fallback.items.map((item) => item.id), ['member-local-push']);
    expect(fallback.unreadCount, 1);

    // A member's read state lives on the backend, and the device copy has no
    // backend ids: neither copy changes until the backend inbox is back.
    final notifier = container.read(notificationInboxProvider.notifier);
    await notifier.markRead('member-local-push');
    await notifier.markAllRead();
    await notifier.clear();
    expect(container.read(notificationInboxProvider), same(fallback));
    expect(
      local.listItems(accountKey: 'member:member-1').single.isRead,
      isFalse,
    );
    expect(remote.mutationCalls, isEmpty);

    remote.failList = false;
    await notifier.refresh();
    final synced = container.read(notificationInboxProvider);
    expect(synced.isRemote, isTrue);
    expect(synced.readOnly, isFalse);
    expect(synced.items.map((item) => item.id), ['remote-1']);
    expect(synced.lastError, isNull);

    await notifier.markAllRead();
    expect(remote.mutationCalls, ['read-all']);
    expect(container.read(notificationInboxProvider).unreadCount, 0);
  });

  test('a guest whose inbox failed to save can still change it', () async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    final local = _FailingOnceInboxRepository(preferences: preferences);
    final container = ProviderContainer.test(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(preferences),
        memberSessionOverride(null),
        pushNotificationInboxRepositoryProvider.overrideWithValue(local),
      ],
    );
    await local.saveRegistrationOwner('guest');
    await local.recordRemoteMessage(
      RemoteMessage(
        messageId: 'guest-push',
        sentTime: DateTime.utc(2026, 7, 14, 12),
        notification: const RemoteNotification(
          title: 'Public update',
          body: 'A synthetic public update.',
        ),
        data: const {
          'type': 'life_post_published',
          'recipientAccount': 'guest',
        },
      ),
    );
    container.listen(notificationInboxProvider, (_, _) {});
    await _waitFor(
      () => container.read(notificationInboxProvider).items.isNotEmpty,
    );
    final notifier = container.read(notificationInboxProvider.notifier);

    await notifier.markAllRead();
    expect(container.read(notificationInboxProvider).lastError, isNotNull);
    expect(container.read(notificationInboxProvider).readOnly, isFalse);

    await notifier.markAllRead();
    expect(container.read(notificationInboxProvider).unreadCount, 0);
  });

  test('clears a signed-in inbox with one archive-all mutation', () async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    final remote = _FakePushNotificationRepository();
    final container = ProviderContainer.test(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(preferences),
        memberSessionOverride(_memberSession),
        pushNotificationRepositoryProvider.overrideWithValue(remote),
      ],
    );
    addTearDown(container.dispose);
    final notifier = container.read(notificationInboxProvider.notifier);

    await _waitFor(
      () => container.read(notificationInboxProvider).items.isNotEmpty,
    );
    await notifier.clear();

    final state = container.read(notificationInboxProvider);
    expect(remote.archiveAllCalls, 1);
    expect(state.isRemote, isTrue);
    expect(state.items, isEmpty);
    expect(state.unreadCount, 0);
    expect(state.lastError, isNull);
  });

  test('a local clear that fails after the archive is reported', () async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final container = ProviderContainer.test(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(preferences),
        appErrorReporterProvider.overrideWithValue(reporter),
        memberSessionOverride(_memberSession),
        pushNotificationRepositoryProvider.overrideWithValue(
          _FakePushNotificationRepository(),
        ),
        pushNotificationInboxRepositoryProvider.overrideWithValue(
          _UnclearableInboxRepository(preferences: preferences),
        ),
      ],
    );
    addTearDown(container.dispose);
    final notifier = container.read(notificationInboxProvider.notifier);

    await _waitFor(
      () => container.read(notificationInboxProvider).items.isNotEmpty,
    );
    await notifier.clear();

    final state = container.read(notificationInboxProvider);
    expect(state.items, isEmpty);
    expect(state.lastError, isNull);
    expect(reporter.recentReports.single.context, 'clearing local pushes');
  });

  test(
    'does not expose the previous member inbox after account switch',
    () async {
      SharedPreferences.setMockInitialValues({});
      final preferences = await SharedPreferences.getInstance();
      final remote = _PendingPushNotificationRepository();
      var currentSession = _memberSession;
      final container = ProviderContainer.test(
        overrides: [
          sharedPreferencesProvider.overrideWithValue(preferences),
          memberSessionOverrideWith(() => currentSession),
          pushNotificationRepositoryProvider.overrideWithValue(remote),
        ],
      );
      addTearDown(container.dispose);
      // Watched, as the Mine tab badge does.
      container.listen(notificationInboxProvider, (_, _) {});
      await _waitFor(() => remote.pending.containsKey('member-1'));

      currentSession = _secondMemberSession;
      container.invalidate(memberSessionProvider);
      await container.read(memberSessionProvider.future);
      await _waitFor(() => remote.pending.containsKey('member-2'));

      remote.complete('member-1', itemId: 'member-1-notification');
      await Future<void>.delayed(Duration.zero);
      expect(
        container.read(notificationInboxProvider).items,
        isNot(
          contains(
            predicate<PushNotificationInboxItem>(
              (item) => item.id == 'member-1-notification',
            ),
          ),
        ),
      );

      remote.complete('member-2', itemId: 'member-2-notification');
      await _waitFor(
        () => container.read(notificationInboxProvider).items.isNotEmpty,
      );
      final state = container.read(notificationInboxProvider);
      expect(state.items.single.id, 'member-2-notification');
      expect(state.isRemote, isTrue);
    },
  );

  test('reports inbox sync and mutation failures the backend did not '
      'answer', () async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final remote = _FakePushNotificationRepository();
    final container = ProviderContainer.test(
      overrides: [
        appErrorReporterProvider.overrideWithValue(reporter),
        sharedPreferencesProvider.overrideWithValue(preferences),
        memberSessionOverride(_memberSession),
        pushNotificationRepositoryProvider.overrideWithValue(remote),
      ],
    );
    final notifier = container.read(notificationInboxProvider.notifier);
    await _waitFor(
      () => container.read(notificationInboxProvider).items.isNotEmpty,
    );

    remote.listError = const ApiError(
      message: 'The inbox is unavailable.',
      statusCode: 503,
      code: 'notification_inbox_unavailable',
    );
    await notifier.refresh();
    expect(
      container.read(notificationInboxProvider).lastError,
      isA<ApiError>(),
    );
    expect(reporter.recentReports, isEmpty);

    remote.listError = const FormatException('unreadCount must be an integer.');
    await notifier.refresh();
    remote.listError = null;
    remote.failMarkRead = true;
    await notifier.markRead('remote-1');

    final state = container.read(notificationInboxProvider);
    expect(state.isRemote, isTrue);
    expect(state.lastError, isA<StateError>());
    expect(reporter.recentReports.map((report) => report.context), [
      'syncing the notification inbox',
      'marking a notification read',
    ]);
  });
}

Future<void> _waitFor(bool Function() predicate) async {
  for (var attempt = 0; attempt < 20; attempt += 1) {
    if (predicate()) return;
    await Future<void>.delayed(Duration.zero);
  }
  fail('Condition was not reached.');
}

class _FakePushNotificationRepository extends PushNotificationRepository {
  _FakePushNotificationRepository()
    : super(apiClient: ApiClient(config: _testAppConfig));

  bool failList = false;
  Object? listError;
  bool failMarkRead = false;
  int archiveAllCalls = 0;
  final mutationCalls = <String>[];

  @override
  Future<MemberNotificationInboxResult> listInbox({
    required MemberSession session,
    int limit = 50,
  }) async {
    if (failList) {
      throw StateError('remote refresh failed');
    }
    if (listError case final error?) throw error;
    return MemberNotificationInboxResult(items: [_remoteItem], unreadCount: 1);
  }

  @override
  Future<PushNotificationInboxItem?> markInboxItemRead({
    required MemberSession session,
    required String notificationId,
  }) async {
    mutationCalls.add('read:$notificationId');
    if (failMarkRead) {
      throw StateError('remote mutation failed');
    }
    return _remoteItem.copyWith(readAt: DateTime.utc(2026, 7, 14, 12, 5));
  }

  @override
  Future<int> markAllInboxRead({required MemberSession session}) async {
    mutationCalls.add('read-all');
    return 1;
  }

  @override
  Future<int> archiveAllInbox({required MemberSession session}) async {
    mutationCalls.add('archive-all');
    archiveAllCalls += 1;
    return 1;
  }
}

class _PendingPushNotificationRepository extends PushNotificationRepository {
  _PendingPushNotificationRepository()
    : super(apiClient: ApiClient(config: _testAppConfig));

  final Map<String, Completer<MemberNotificationInboxResult>> pending = {};

  @override
  Future<MemberNotificationInboxResult> listInbox({
    required MemberSession session,
    int limit = 50,
  }) {
    final completer = Completer<MemberNotificationInboxResult>();
    pending[session.member.id] = completer;
    return completer.future;
  }

  void complete(String memberId, {required String itemId}) {
    pending
        .remove(memberId)!
        .complete(
          MemberNotificationInboxResult(
            items: [
              PushNotificationInboxItem(
                id: itemId,
                type: NotificationType.lifePostPublished,
                title: 'Update',
                body: 'Member-specific update',
                receivedAt: DateTime.utc(2026, 7, 14, 12),
                data: const {},
              ),
            ],
            unreadCount: 1,
          ),
        );
  }
}

final _remoteItem = PushNotificationInboxItem(
  id: 'remote-1',
  type: NotificationType.sermonPublished,
  title: 'New sermon',
  body: 'Romans 8',
  receivedAt: DateTime.utc(2026, 7, 14, 12),
  data: {'sermonId': 'sermon-1'},
);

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

const _secondMemberSession = MemberSession(
  accessToken: 'member-token-2',
  member: MemberProfile(
    id: 'member-2',
    email: 'member2@example.com',
    displayName: 'Second Member',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);

const _testAppConfig = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: true,
);

/// Its first mark-all-read fails, as a preferences write can.
class _FailingOnceInboxRepository extends PushNotificationInboxRepository {
  _FailingOnceInboxRepository({required super.preferences});

  bool _failed = false;

  @override
  Future<void> markAllRead({required String accountKey}) async {
    if (!_failed) {
      _failed = true;
      throw StateError('preferences write failed');
    }
    await super.markAllRead(accountKey: accountKey);
  }
}

class _UnclearableInboxRepository extends PushNotificationInboxRepository {
  _UnclearableInboxRepository({required super.preferences});

  @override
  Future<void> clear({required String accountKey}) async {
    throw StateError('preferences write failed');
  }
}
