import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/services.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/firebase/firebase_app_initializer.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_inbox_repository.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_platform_service.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_platform_types.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  /// Starts the service on a cold start opened from [_openedPush], sent to
  /// member-1, with [owner] the registration owner an earlier run left.
  Future<
    ({
      PushNotificationInboxRepository inbox,
      List<RecordedPushNotification> recorded,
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
    final recorded = <RecordedPushNotification>[];
    final subscription = inbox.recorded.listen(recorded.add);
    addTearDown(subscription.cancel);
    final service = FirebasePushNotificationPlatformService(
      preferences: preferences,
      firebaseInitializer: _FakeFirebaseInitializer(),
      inboxRepository: inbox,
      messaging: _FakeMessaging(initialMessage: _openedPush),
      localNotifications: _FakeLocalNotifications(),
    );
    addTearDown(service.dispose);
    final routes = <String?>[];

    final result = await service.start(
      onRoute: routes.add,
      onTokenRefresh: (_) async {},
    );
    await Future<void>.delayed(Duration.zero);
    expect(result.supported, isTrue);
    return (inbox: inbox, recorded: recorded, routes: routes);
  }

  test(
    'records a cold-start opened push under the persisted registration owner',
    () async {
      // A registration from an earlier run left the owner; this run starts
      // before the member session is restored.
      final (:inbox, :recorded, :routes) = await coldStartFromTray(
        owner: 'member:member-1',
      );

      expect(routes, ['/sermons/sermon-1']);
      final memberItems = inbox.listItems(accountKey: 'member:member-1');
      expect(memberItems.single.id, 'opened-push');
      expect(memberItems.single.isRead, isTrue);
      expect(inbox.listItems(accountKey: 'guest'), isEmpty);
      expect(recorded.single.accountKey, 'member:member-1');
    },
  );

  test(
    'routes a member push opened after sign-out without keeping it',
    () async {
      // The member signed out, and the device registered as a guest, after
      // the push reached the system tray.
      final (:inbox, :recorded, :routes) = await coldStartFromTray(
        owner: 'guest',
      );

      expect(routes, ['/sermons/sermon-1']);
      expect(inbox.listItems(accountKey: 'guest'), isEmpty);
      expect(inbox.listItems(accountKey: 'member:member-1'), isEmpty);
      expect(recorded, isEmpty);
    },
  );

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
      messaging: messaging,
      localNotifications: _FakeLocalNotifications(),
    );
    addTearDown(service.dispose);
    final routes = <String?>[];
    Future<PushNotificationPlatformStartResult> start() =>
        service.start(onRoute: routes.add, onTokenRefresh: (_) async {});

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
