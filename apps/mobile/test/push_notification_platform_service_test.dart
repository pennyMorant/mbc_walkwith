import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/services.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/firebase/firebase_app_initializer.dart';
import 'package:mbc_walkwith/features/notifications/data/push_banner_payload.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_inbox_repository.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_platform_service.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_platform_types.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'local_notifications_test_support.dart';

void main() {
  /// Starts the service on a cold start opened from [_openedPush], sent to
  /// member-1, with [owner] the registration owner an earlier run left.
  Future<
    ({
      PushNotificationInboxRepository inbox,
      List<PushInboxChange> changes,
      List<String?> routes,
    })
  >
  coldStartFromTray({required String owner}) async {
    SharedPreferences.setMockInitialValues({
      'push_notification_registration_owner': owner,
    });
    final preferences = await SharedPreferences.getInstance();
    final inbox = PushNotificationInboxRepository(preferences: preferences);
    addTearDown(inbox.dispose);
    final changes = <PushInboxChange>[];
    final subscription = inbox.changes.listen(changes.add);
    addTearDown(subscription.cancel);
    final service = FirebasePushNotificationPlatformService(
      preferences: preferences,
      firebaseInitializer: _FakeFirebaseInitializer(),
      inboxRepository: inbox,
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      messaging: _FakeMessaging(initialMessage: _openedPush),
      localNotifications: _FakeLocalNotifications(),
    );
    addTearDown(service.dispose);
    final routes = <String?>[];

    final result = await service.start(
      onOpened: (push) => routes.add(push.route),
      onTokenRefresh: (_) async {},
    );
    await Future<void>.delayed(Duration.zero);
    expect(result.supported, isTrue);
    return (inbox: inbox, changes: changes, routes: routes);
  }

  test(
    'records a cold-start opened push under the persisted registration owner',
    () async {
      // A registration from an earlier run left the owner; this run starts
      // before the member session is restored.
      final (:inbox, :changes, :routes) = await coldStartFromTray(
        owner: 'member:member-1',
      );

      expect(routes, ['/sermons/sermon-1']);
      final memberItems = inbox.listItems(accountKey: 'member:member-1');
      expect(memberItems.single.id, 'opened-push');
      expect(memberItems.single.isRead, isTrue);
      expect(inbox.listItems(accountKey: 'guest'), isEmpty);
      expect(
        changes.single,
        isA<PushInboxReceived>().having(
          (change) => change.accountKey,
          'accountKey',
          'member:member-1',
        ),
      );
    },
  );

  test(
    'routes a member push opened after sign-out without keeping it',
    () async {
      // The member signed out, and the device registered as a guest, after
      // the push reached the system tray.
      final (:inbox, :changes, :routes) = await coldStartFromTray(
        owner: 'guest',
      );

      expect(routes, ['/sermons/sermon-1']);
      expect(inbox.listItems(accountKey: 'guest'), isEmpty);
      expect(inbox.listItems(accountKey: 'member:member-1'), isEmpty);
      expect(changes, isEmpty);
    },
  );

  test('a push that arrives while the App is open is kept unread and its '
      'banner names the item it was kept as', () async {
    SharedPreferences.setMockInitialValues({
      'push_notification_registration_owner': 'guest',
    });
    final preferences = await SharedPreferences.getInstance();
    final inbox = PushNotificationInboxRepository(preferences: preferences);
    addTearDown(inbox.dispose);
    final foreground = StreamController<RemoteMessage>();
    addTearDown(foreground.close);
    final plugin = FakeLocalNotificationsPlugin();
    final service = FirebasePushNotificationPlatformService(
      preferences: preferences,
      firebaseInitializer: _FakeFirebaseInitializer(),
      inboxRepository: inbox,
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      messaging: _FakeMessaging(),
      foregroundMessages: foreground.stream,
      localNotifications: plugin,
    );
    addTearDown(service.dispose);
    await service.start(onOpened: (_) {}, onTokenRefresh: (_) async {});

    foreground.add(_foregroundPush('guest-push', to: 'guest'));
    await pumpEventQueue();
    // Another account's push is shown but not kept.
    foreground.add(_foregroundPush('member-push', to: 'member:member-1'));
    await pumpEventQueue();

    expect(inbox.listItems(accountKey: 'guest').single.isRead, isFalse);
    final [kept, notKept] = [
      for (final shown in plugin.shown)
        PushBannerPayload.decode(shown.payload!)!,
    ];
    expect(kept.route, '/sermons/sermon-1');
    expect(kept.kept, (accountKey: 'guest', itemId: 'guest-push'));
    expect(notKept.route, '/sermons/sermon-1');
    expect(notKept.kept, isNull);
  });

  group('a push the local inbox fails to keep', () {
    Future<
      ({
        FirebasePushNotificationPlatformService service,
        LocalAppErrorReporter reporter,
        List<String?> routes,
      })
    >
    start({
      RemoteMessage? initialMessage,
      Stream<RemoteMessage>? foreground,
      FakeLocalNotificationsPlugin? plugin,
    }) async {
      SharedPreferences.setMockInitialValues({
        'push_notification_registration_owner': 'guest',
      });
      final inbox = _FailingInbox(
        preferences: await SharedPreferences.getInstance(),
      );
      addTearDown(inbox.dispose);
      final reporter = LocalAppErrorReporter(logToConsole: false);
      final service = FirebasePushNotificationPlatformService(
        preferences: await SharedPreferences.getInstance(),
        firebaseInitializer: _FakeFirebaseInitializer(),
        inboxRepository: inbox,
        errorReporter: reporter,
        messaging: _FakeMessaging(initialMessage: initialMessage),
        foregroundMessages: foreground,
        localNotifications: plugin ?? _FakeLocalNotifications(),
      );
      addTearDown(service.dispose);
      final routes = <String?>[];
      await service.start(
        onOpened: (push) => routes.add(push.route),
        onTokenRefresh: (_) async {},
      );
      await pumpEventQueue();
      return (service: service, reporter: reporter, routes: routes);
    }

    test('while the App is open is still shown, and reported once', () async {
      final foreground = StreamController<RemoteMessage>();
      addTearDown(foreground.close);
      final plugin = FakeLocalNotificationsPlugin();
      final (service: _, :reporter, routes: _) = await start(
        foreground: foreground.stream,
        plugin: plugin,
      );

      foreground.add(_foregroundPush('guest-push', to: 'guest'));
      await pumpEventQueue();

      final shown = PushBannerPayload.decode(plugin.shown.single.payload!)!;
      expect(shown.route, '/sermons/sermon-1');
      expect(shown.kept, isNull);
      expect(reporter.recentReports.map((report) => report.context), [
        'keeping a push shown while the App is open',
      ]);
    });

    test('opened from the system tray still opens its screen, and is '
        'reported once', () async {
      final (service: _, :reporter, :routes) = await start(
        initialMessage: _openedPush,
      );

      expect(routes, ['/sermons/sermon-1']);
      expect(reporter.recentReports.map((report) => report.context), [
        'keeping a push opened from the system tray',
      ]);
    });
  });

  test('a push whose banner fails to show is still kept, and the failure '
      'is reported once', () async {
    SharedPreferences.setMockInitialValues({
      'push_notification_registration_owner': 'guest',
    });
    final preferences = await SharedPreferences.getInstance();
    final inbox = PushNotificationInboxRepository(preferences: preferences);
    addTearDown(inbox.dispose);
    final foreground = StreamController<RemoteMessage>();
    addTearDown(foreground.close);
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final service = FirebasePushNotificationPlatformService(
      preferences: preferences,
      firebaseInitializer: _FakeFirebaseInitializer(),
      inboxRepository: inbox,
      errorReporter: reporter,
      messaging: _FakeMessaging(),
      foregroundMessages: foreground.stream,
      localNotifications: _BannerFailingPlugin(),
    );
    addTearDown(service.dispose);
    await service.start(onOpened: (_) {}, onTokenRefresh: (_) async {});

    foreground.add(_foregroundPush('guest-push', to: 'guest'));
    await pumpEventQueue();

    expect(inbox.listItems(accountKey: 'guest').single.id, 'guest-push');
    expect(reporter.recentReports.map((report) => report.context), [
      'showing a push while the App is open',
    ]);
  });

  group('the backend inbox item a push names', () {
    Future<
      ({
        StreamController<RemoteMessage> opened,
        StreamController<RemoteMessage> foreground,
        FakeLocalNotificationsPlugin plugin,
        List<OpenedPush> pushes,
      })
    >
    start({RemoteMessage? initialMessage}) async {
      SharedPreferences.setMockInitialValues({
        'push_notification_registration_owner': 'member:member-1',
      });
      final preferences = await SharedPreferences.getInstance();
      final inbox = PushNotificationInboxRepository(preferences: preferences);
      addTearDown(inbox.dispose);
      final opened = StreamController<RemoteMessage>();
      addTearDown(opened.close);
      final foreground = StreamController<RemoteMessage>();
      addTearDown(foreground.close);
      final plugin = FakeLocalNotificationsPlugin();
      final service = FirebasePushNotificationPlatformService(
        preferences: preferences,
        firebaseInitializer: _FakeFirebaseInitializer(),
        inboxRepository: inbox,
        errorReporter: LocalAppErrorReporter(logToConsole: false),
        messaging: _FakeMessaging(initialMessage: initialMessage),
        foregroundMessages: foreground.stream,
        openedMessages: opened.stream,
        localNotifications: plugin,
      );
      addTearDown(service.dispose);
      final pushes = <OpenedPush>[];
      await service.start(onOpened: pushes.add, onTokenRefresh: (_) async {});
      await pumpEventQueue();
      return (
        opened: opened,
        foreground: foreground,
        plugin: plugin,
        pushes: pushes,
      );
    }

    test('is handed on with a push opened from the system tray, at a cold '
        'start and while the App runs', () async {
      final (:opened, foreground: _, plugin: _, :pushes) = await start(
        initialMessage: _foregroundPush(
          'cold-push',
          to: 'member:member-1',
          inboxItemId: 'inbox-item-1',
        ),
      );

      opened.add(
        _foregroundPush(
          'warm-push',
          to: 'member:member-1',
          inboxItemId: 'inbox-item-2',
        ),
      );
      // A guest's push names no backend item, even with a stray key.
      opened.add(
        _foregroundPush('guest-push', to: 'guest', inboxItemId: 'stray'),
      );
      opened.add(_foregroundPush('no-item-push', to: 'member:member-1'));
      await pumpEventQueue();

      expect(pushes, [
        (
          route: '/sermons/sermon-1',
          backendItem: (accountKey: 'member:member-1', itemId: 'inbox-item-1'),
        ),
        (
          route: '/sermons/sermon-1',
          backendItem: (accountKey: 'member:member-1', itemId: 'inbox-item-2'),
        ),
        (route: '/sermons/sermon-1', backendItem: null),
        (route: '/sermons/sermon-1', backendItem: null),
      ]);
    });

    test('is named by the banner of a push shown while the App is open, '
        'kept or not', () async {
      final (opened: _, :foreground, :plugin, pushes: _) = await start();

      foreground.add(
        _foregroundPush(
          'member-push',
          to: 'member:member-1',
          inboxItemId: 'inbox-item-1',
        ),
      );
      // Another member's push is not kept; its banner still names the item
      // for that member, which a tap marks only for them.
      foreground.add(
        _foregroundPush(
          'other-member-push',
          to: 'member:member-2',
          inboxItemId: 'inbox-item-2',
        ),
      );
      foreground.add(
        _foregroundPush('guest-push', to: 'guest', inboxItemId: 'stray'),
      );
      await pumpEventQueue();

      final banners = [
        for (final shown in plugin.shown)
          PushBannerPayload.decode(shown.payload!)!,
      ];
      expect(banners.map((banner) => banner.backendItem), [
        (accountKey: 'member:member-1', itemId: 'inbox-item-1'),
        (accountKey: 'member:member-2', itemId: 'inbox-item-2'),
        null,
      ]);
      expect(banners.map((banner) => banner.kept?.itemId), [
        'member-push',
        null,
        null,
      ]);
    });
  });

  test('a start that fails after Firebase started is not kept: the next '
      'start runs again and handles the opened push', () async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    final inbox = PushNotificationInboxRepository(preferences: preferences);
    addTearDown(inbox.dispose);
    final messaging = _FakeMessaging(
      initialMessage: _openedPush,
      failingInitialMessageLookups: 1,
    );
    final service = FirebasePushNotificationPlatformService(
      preferences: preferences,
      firebaseInitializer: _FakeFirebaseInitializer(),
      inboxRepository: inbox,
      errorReporter: LocalAppErrorReporter(logToConsole: false),
      messaging: messaging,
      localNotifications: _FakeLocalNotifications(),
    );
    addTearDown(service.dispose);
    final routes = <String?>[];
    Future<PushNotificationPlatformStartResult> start() => service.start(
      onOpened: (push) => routes.add(push.route),
      onTokenRefresh: (_) async {},
    );

    await expectLater(start(), throwsA(isA<PlatformException>()));
    expect(service.isReady, isFalse);

    final result = await start();
    expect(result.supported, isTrue);
    expect(service.isReady, isTrue);
    expect(messaging.initialMessageLookups, 2);
    expect(routes, ['/sermons/sermon-1']);

    // Started: a later start shares the result.
    await start();
    expect(messaging.initialMessageLookups, 2);
  });
}

const _openedPush = RemoteMessage(
  messageId: 'opened-push',
  notification: RemoteNotification(
    title: 'New sermon',
    body: 'A synthetic sermon for testing.',
  ),
  data: {
    'type': 'sermon_published',
    'sermonId': 'sermon-1',
    'recipientAccount': 'member:member-1',
  },
);

RemoteMessage _foregroundPush(
  String id, {
  required String to,
  String? inboxItemId,
}) {
  return RemoteMessage(
    messageId: id,
    notification: const RemoteNotification(
      title: 'New sermon',
      body: 'A synthetic sermon for testing.',
    ),
    data: {
      'type': 'sermon_published',
      'sermonId': 'sermon-1',
      'recipientAccount': to,
      'inboxItemId': ?inboxItemId,
    },
  );
}

/// Local storage that fails to keep any push.
class _FailingInbox extends PushNotificationInboxRepository {
  _FailingInbox({required super.preferences});

  @override
  Future<RecordedPushNotification?> recordRemoteMessage(
    RemoteMessage message, {
    bool markRead = false,
  }) async {
    throw PlatformException(code: 'storage_unavailable');
  }
}

/// The local notifications plugin failing to show a banner.
class _BannerFailingPlugin extends FakeLocalNotificationsPlugin {
  @override
  Future<void> show({
    required int id,
    String? title,
    String? body,
    NotificationDetails? notificationDetails,
    String? payload,
  }) async {
    throw PlatformException(code: 'notifications_unavailable');
  }
}

class _FakeFirebaseInitializer extends Fake implements FirebaseAppInitializer {
  @override
  Future<FirebaseApp> ensureInitialized() async => _FakeFirebaseApp();
}

class _FakeFirebaseApp extends Fake implements FirebaseApp {}

class _FakeMessaging extends Fake implements FirebaseMessaging {
  _FakeMessaging({this.initialMessage, this.failingInitialMessageLookups = 0});

  final RemoteMessage? initialMessage;
  int failingInitialMessageLookups;
  int initialMessageLookups = 0;

  @override
  Future<void> setForegroundNotificationPresentationOptions({
    bool alert = false,
    bool badge = false,
    bool sound = false,
  }) async {}

  @override
  Stream<String> get onTokenRefresh => const Stream.empty();

  @override
  Future<RemoteMessage?> getInitialMessage() async {
    initialMessageLookups += 1;
    if (failingInitialMessageLookups > 0) {
      failingInitialMessageLookups -= 1;
      throw PlatformException(code: 'messaging_unavailable');
    }
    return initialMessage;
  }
}

class _FakeLocalNotifications extends Fake
    implements FlutterLocalNotificationsPlugin {
  @override
  Future<bool?> initialize({
    required InitializationSettings settings,
    DidReceiveNotificationResponseCallback? onDidReceiveNotificationResponse,
    DidReceiveBackgroundNotificationResponseCallback?
    onDidReceiveBackgroundNotificationResponse,
  }) async => true;

  @override
  T? resolvePlatformSpecificImplementation<
    T extends FlutterLocalNotificationsPlatform
  >() => null;
}
