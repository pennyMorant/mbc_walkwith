import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/platform/local_notifications.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/notifications/application/notification_inbox_provider.dart';
import 'package:mbc_walkwith/features/notifications/application/notification_opener.dart';
import 'package:mbc_walkwith/features/notifications/data/push_banner_payload.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_inbox_repository.dart';
import 'package:mbc_walkwith/features/notifications/domain/push_notification_inbox_item.dart';
import 'package:mbc_walkwith/features/notifications/domain/notification_type.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_repository.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'local_notifications_test_support.dart';
import 'member_session_test_support.dart';

void main() {
  test(
    'a guest sees a new push and its unread count without refreshing',
    () async {
      final container = await _container(session: () => null);
      final inbox = container.read(pushNotificationInboxRepositoryProvider);
      await inbox.saveRegistrationOwner('guest');
      container.listen(notificationInboxProvider, (_, _) {});
      await _waitFor(() => !_state(container).isSyncing);
      expect(_state(container).items, isEmpty);

      await inbox.recordRemoteMessage(_push('guest-push', to: 'guest'));
      await _waitFor(() => _state(container).items.isNotEmpty);

      final state = _state(container);
      expect(state.items.single.id, 'guest-push');
      expect(state.unreadCount, 1);
      expect(state.isRemote, isFalse);
    },
  );

  test(
    'a member push recorded before sign-out stays out of the guest inbox',
    () async {
      MemberSession? currentSession = _memberSession;
      final container = await _container(session: () => currentSession);
      final inbox = container.read(pushNotificationInboxRepositoryProvider);
      await inbox.saveRegistrationOwner('guest');
      await inbox.recordRemoteMessage(_push('guest-push', to: 'guest'));
      await inbox.saveRegistrationOwner('member:member-1');
      container.listen(notificationInboxProvider, (_, _) {});
      await _waitFor(() => _state(container).isRemote);
      await inbox.recordRemoteMessage(
        _push('members-only-push', to: 'member:member-1'),
      );

      currentSession = null;
      container.invalidate(memberSessionProvider);
      await container.read(memberSessionProvider.future);
      // The pending inbox shows while the guest account resolves.
      await _waitFor(
        () => !_state(container).isRemote && !_state(container).isSyncing,
      );

      expect(_ids(_state(container).items), ['guest-push']);
      expect(inbox.listItems(accountKey: 'member:member-1'), isEmpty);
    },
  );

  test('a member push that arrives after sign-out is dropped from the '
      'device', () async {
    final container = await _container(session: () => null);
    final inbox = container.read(pushNotificationInboxRepositoryProvider);
    container.listen(notificationInboxProvider, (_, _) {});
    await _waitFor(() => !_state(container).isSyncing);

    // The session ended without a revoke, so the device is still registered
    // to the member until it registers as a guest: the repository keeps the
    // push under its owner, and the guest inbox drops it.
    await inbox.saveRegistrationOwner('member:member-1');
    final kept = await inbox.recordRemoteMessage(
      _push('members-only-push', to: 'member:member-1'),
    );
    expect(kept?.accountKey, 'member:member-1');
    await _waitFor(
      () => inbox.listItems(accountKey: 'member:member-1').isEmpty,
    );

    expect(_state(container).items, isEmpty);
  });

  test('a push for a member resyncs the backend inbox', () async {
    final remote = _CountingPushNotificationRepository();
    final container = await _container(
      session: () => _memberSession,
      remote: remote,
    );
    final inbox = container.read(pushNotificationInboxRepositoryProvider);
    await inbox.saveRegistrationOwner('member:member-1');
    container.listen(notificationInboxProvider, (_, _) {});
    await _waitFor(() => remote.listCalls == 1 && !_state(container).isSyncing);

    await inbox.recordRemoteMessage(
      _push('members-only-push', to: 'member:member-1'),
    );
    await _waitFor(() => remote.listCalls == 2 && !_state(container).isSyncing);

    final state = _state(container);
    expect(state.isRemote, isTrue);
    expect(_ids(state.items), ['remote-2']);
    expect(state.unreadCount, 2);
  });

  test(
    'pushes during a sync queue one more sync instead of overlapping',
    () async {
      final remote = _CountingPushNotificationRepository(hold: true);
      final container = await _container(
        session: () => _memberSession,
        remote: remote,
      );
      final inbox = container.read(pushNotificationInboxRepositoryProvider);
      await inbox.saveRegistrationOwner('member:member-1');
      container.listen(notificationInboxProvider, (_, _) {});
      await _waitFor(() => remote.held.length == 1);

      await inbox.recordRemoteMessage(
        _push('first-push', to: 'member:member-1'),
      );
      await inbox.recordRemoteMessage(
        _push('second-push', to: 'member:member-1'),
      );
      await _settle();
      expect(remote.listCalls, 1);

      remote.releaseNext();
      await _waitFor(() => remote.held.length == 1);
      expect(remote.listCalls, 2);
      remote.releaseNext();
      await _settle();

      expect(remote.listCalls, 2);
      expect(_state(container).isSyncing, isFalse);
      expect(_ids(_state(container).items), ['remote-2']);
    },
  );

  test(
    'a paused inbox keeps a push for the member who signed in meanwhile',
    () async {
      final container = await _container(session: () => null, controlled: true);
      final inbox = container.read(pushNotificationInboxRepositoryProvider);
      await inbox.saveRegistrationOwner('guest');
      final badge = container.listen(notificationInboxProvider, (_, _) {});
      await _waitFor(() => !_state(container).isSyncing);

      // The Mine tab is hidden, so its badge no longer listens.
      badge.pause();
      (container.read(
        memberSessionProvider.notifier,
      ) as ControlledMemberSessionNotifier).adopt(_memberSession);
      await _settle();
      await inbox.saveRegistrationOwner('member:member-1');
      await inbox.recordRemoteMessage(
        _push('signed-in-push', to: 'member:member-1'),
      );
      await _settle();

      expect(_ids(inbox.listItems(accountKey: 'member:member-1')), [
        'signed-in-push',
      ]);
    },
  );

  test('a late push for the signed-out member never shows and is dropped '
      'once the paused inbox resolves the guest', () async {
    final container = await _container(
      session: () => _memberSession,
      controlled: true,
    );
    final inbox = container.read(pushNotificationInboxRepositoryProvider);
    final badge = container.listen(notificationInboxProvider, (_, _) {});
    await _waitFor(() => _state(container).isRemote);

    // The Mine tab is hidden and the session expires. A member upsert that
    // was under way then lands and saves the member as owner, and the
    // member's push arrives before the guest registration.
    badge.pause();
    (container.read(
      memberSessionProvider.notifier,
    ) as ControlledMemberSessionNotifier).adopt(null);
    await _settle();
    await inbox.saveRegistrationOwner('member:member-1');
    await inbox.recordRemoteMessage(
      _push('late-member-push', to: 'member:member-1'),
    );
    await _settle();

    badge.resume();
    await _waitFor(
      () => !_state(container).isRemote && !_state(container).isSyncing,
    );
    expect(_state(container).items, isEmpty);
    await _waitFor(
      () => inbox.listItems(accountKey: 'member:member-1').isEmpty,
    );
  });

  test('a tap on a guest push shown while the App was open clears its '
      'unread count', () async {
    final plugin = FakeLocalNotificationsPlugin();
    final container = await _container(
      session: () => null,
      overrides: [
        localNotificationsProvider.overrideWithValue(
          LocalNotifications(plugin: plugin),
        ),
      ],
    );
    final inbox = container.read(pushNotificationInboxRepositoryProvider);
    await inbox.saveRegistrationOwner('guest');
    container.listen(notificationInboxProvider, (_, _) {});
    final kept = await inbox.recordRemoteMessage(
      _push('guest-push', to: 'guest'),
    );
    await _waitFor(() => _state(container).unreadCount == 1);
    final routes = <String>[];
    await container.read(notificationOpenerProvider).start(routes.add);

    plugin.tap(
      PushBannerPayload(
        route: '/life/posts/post-1',
        kept: (accountKey: kept!.accountKey, itemId: kept.item.id),
      ).encode(),
    );
    await _waitFor(() => _state(container).unreadCount == 0);

    expect(_state(container).items.single.isRead, isTrue);
    expect(routes, ['/life/posts/post-1']);
  });

  test('a tap on a member push shown while the App was open is not taken '
      'for a new push, so the backend inbox is not synced again', () async {
    final plugin = FakeLocalNotificationsPlugin();
    final remote = _CountingPushNotificationRepository();
    final container = await _container(
      session: () => _memberSession,
      remote: remote,
      overrides: [
        localNotificationsProvider.overrideWithValue(
          LocalNotifications(plugin: plugin),
        ),
      ],
    );
    final inbox = container.read(pushNotificationInboxRepositoryProvider);
    await inbox.saveRegistrationOwner('member:member-1');
    container.listen(notificationInboxProvider, (_, _) {});
    await _waitFor(() => remote.listCalls == 1 && !_state(container).isSyncing);
    final kept = await inbox.recordRemoteMessage(
      _push('members-only-push', to: 'member:member-1'),
    );
    await _waitFor(() => remote.listCalls == 2 && !_state(container).isSyncing);
    await container.read(notificationOpenerProvider).start((_) {});

    plugin.tap(
      PushBannerPayload(
        kept: (accountKey: kept!.accountKey, itemId: kept.item.id),
      ).encode(),
    );
    await _waitFor(
      () => inbox.listItems(accountKey: 'member:member-1').single.isRead,
    );
    await _settle();

    // Only the device copy is read; the backend inbox stays as synced.
    expect(remote.listCalls, 2);
    expect(_state(container).isRemote, isTrue);
    expect(_ids(_state(container).items), ['remote-2']);
  });

  test('a tap on a banner marks its item read in the member\'s read-only '
      'fallback', () async {
    final plugin = FakeLocalNotificationsPlugin();
    final container = await _container(
      session: () => _memberSession,
      remote: _CountingPushNotificationRepository(failing: true),
      overrides: [
        localNotificationsProvider.overrideWithValue(
          LocalNotifications(plugin: plugin),
        ),
      ],
    );
    final inbox = container.read(pushNotificationInboxRepositoryProvider);
    await inbox.saveRegistrationOwner('member:member-1');
    final kept = await inbox.recordRemoteMessage(
      _push('members-only-push', to: 'member:member-1'),
    );
    // The first backend sync fails, so the member's kept push shows.
    container.listen(notificationInboxProvider, (_, _) {});
    await _waitFor(
      () => _state(container).readOnly && !_state(container).isSyncing,
    );
    expect(_ids(_state(container).items), ['members-only-push']);
    expect(_state(container).unreadCount, 1);
    await container.read(notificationOpenerProvider).start((_) {});

    plugin.tap(
      PushBannerPayload(
        kept: (accountKey: kept!.accountKey, itemId: kept.item.id),
      ).encode(),
    );
    await _waitFor(() => _state(container).unreadCount == 0);

    final state = _state(container);
    expect(state.items.single.isRead, isTrue);
    expect(state.readOnly, isTrue);
    expect(state.isRemote, isFalse);
    expect(state.lastError, isA<ApiError>());
  });

  test('shows no account until the member session resolves', () async {
    final session = Completer<MemberSession?>();
    final container = await _container(session: () => session.future);
    final inbox = container.read(pushNotificationInboxRepositoryProvider);
    await inbox.saveRegistrationOwner('guest');
    await inbox.recordRemoteMessage(_push('guest-push', to: 'guest'));

    container.listen(notificationInboxProvider, (_, _) {});
    await _settle();
    expect(_state(container).items, isEmpty);
    expect(_state(container).isSyncing, isTrue);

    session.complete(null);
    await _waitFor(() => _state(container).items.isNotEmpty);
    expect(_ids(_state(container).items), ['guest-push']);
  });
}

// Tests listen to the inbox as the Mine tab badge watches it: an inbox no one
// watches is paused and catches up on the account only when read.
/// With [controlled], the session restores once from [session] and then
/// changes only through [ControlledMemberSessionNotifier.adopt].
Future<ProviderContainer> _container({
  required FutureOr<MemberSession?> Function() session,
  PushNotificationRepository? remote,
  bool controlled = false,
  List<Override> overrides = const [],
}) async {
  SharedPreferences.setMockInitialValues({});
  final preferences = await SharedPreferences.getInstance();
  return ProviderContainer.test(
    overrides: [
      sharedPreferencesProvider.overrideWithValue(preferences),
      if (controlled)
        memberSessionProvider.overrideWith(
          () => ControlledMemberSessionNotifier(Future.value(session())),
        )
      else
        memberSessionOverrideWith(session),
      pushNotificationRepositoryProvider.overrideWithValue(
        remote ?? _CountingPushNotificationRepository(),
      ),
      ...overrides,
    ],
  );
}

NotificationInboxState _state(ProviderContainer container) {
  return container.read(notificationInboxProvider);
}

List<String> _ids(List<PushNotificationInboxItem> items) {
  return items.map((item) => item.id).toList();
}

Future<void> _waitFor(bool Function() predicate) async {
  for (var attempt = 0; attempt < 20; attempt += 1) {
    if (predicate()) return;
    await Future<void>.delayed(Duration.zero);
  }
  fail('Condition was not reached.');
}

Future<void> _settle() async {
  for (var attempt = 0; attempt < 10; attempt += 1) {
    await Future<void>.delayed(Duration.zero);
  }
}

/// A push the backend sent to the account [to].
RemoteMessage _push(String id, {required String to}) {
  return RemoteMessage(
    messageId: id,
    sentTime: DateTime.utc(2026, 7, 14, 12),
    notification: const RemoteNotification(
      title: 'Church update',
      body: 'A synthetic update for testing.',
    ),
    data: {
      'type': 'life_post_published',
      'lifePostId': 'post-1',
      'recipientAccount': to,
    },
  );
}

/// Answers the n-th inbox read with `remote-<n>` and an unread count of n.
class _CountingPushNotificationRepository extends PushNotificationRepository {
  _CountingPushNotificationRepository({this.hold = false, this.failing = false})
    : super(apiClient: ApiClient(config: _testAppConfig));

  /// Keeps each read open until [releaseNext].
  final bool hold;

  /// Fails each read as the backend being offline does.
  final bool failing;
  final List<Completer<MemberNotificationInboxResult>> held = [];
  int listCalls = 0;

  @override
  Future<MemberNotificationInboxResult> listInbox({
    required MemberSession session,
    int limit = 50,
  }) {
    listCalls += 1;
    if (failing) {
      return Future.error(const ApiError(message: 'The backend is offline.'));
    }
    final result = MemberNotificationInboxResult(
      items: [
        PushNotificationInboxItem(
          id: 'remote-$listCalls',
          type: NotificationType.lifePostPublished,
          title: 'Members update',
          body: 'A synthetic member update.',
          receivedAt: DateTime.utc(2026, 7, 14, 12),
          data: const {},
        ),
      ],
      unreadCount: listCalls,
    );
    if (!hold) return Future.value(result);
    final completer = Completer<MemberNotificationInboxResult>();
    held.add(completer);
    return completer.future.then((_) => result);
  }

  void releaseNext() {
    held
        .removeAt(0)
        .complete(
          const MemberNotificationInboxResult(items: [], unreadCount: 0),
        );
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

const _testAppConfig = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: true,
);
