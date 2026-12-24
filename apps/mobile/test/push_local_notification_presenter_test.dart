import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/notifications/data/push_banner_payload.dart';
import 'package:mbc_walkwith/features/notifications/data/push_local_notification_presenter.dart';
import 'package:mbc_walkwith/features/notifications/domain/notification_type.dart';
import 'package:mbc_walkwith/features/notifications/domain/push_notification_inbox_item.dart';

import 'local_notifications_test_support.dart';

void main() {
  test('a push shown while the App is open carries the screen it opens, the '
      'item it was kept as and the monochrome status-bar icon', () async {
    final plugin = FakeLocalNotificationsPlugin();
    final presenter = PushLocalNotificationPresenter(
      localNotifications: plugin,
    );

    await presenter.createChannel();
    await presenter.showForegroundNotification(
      const RemoteMessage(
        messageId: 'sermon-push',
        notification: RemoteNotification(
          title: 'New sermon',
          body: 'A synthetic sermon.',
        ),
        data: {
          'type': 'sermon_published',
          'route': '/sermons',
          'sermonId': 'sermon-1',
        },
      ),
      kept: (accountKey: 'guest', item: _keptItem('sermon-push')),
    );

    // The presenter never initializes the plugin: that would replace the
    // tap handler LocalNotifications installs.
    expect(plugin.initializeCount, 0);
    final payload = PushBannerPayload.decode(plugin.shown.single.payload!)!;
    expect(payload.route, '/sermons/sermon-1');
    expect(payload.kept, (accountKey: 'guest', itemId: 'sermon-push'));
    expect(
      plugin.shown.single.details!.android!.icon,
      '@drawable/ic_launcher_monochrome',
    );
  });

  test('a push that names no screen carries no route', () async {
    final plugin = FakeLocalNotificationsPlugin();
    final presenter = PushLocalNotificationPresenter(
      localNotifications: plugin,
    );

    await presenter.showForegroundNotification(
      const RemoteMessage(
        notification: RemoteNotification(
          title: 'Church update',
          body: 'A synthetic update of a type this App does not know.',
        ),
        data: {'type': 'unknown_type', 'route': '/mine/giving'},
      ),
    );

    // A tap on it leaves the screen as it is.
    final payload = PushBannerPayload.decode(plugin.shown.single.payload!)!;
    expect(payload.route, isNull);
    expect(payload.kept, isNull);
  });

  test('a reminder route is no banner payload, and a damaged banner payload '
      'is a FormatException', () {
    expect(PushBannerPayload.decode('/mine/reading-plans'), isNull);
    for (final damaged in [
      '{"route":',
      '{"route": 5}',
      '{"itemId": "banner-push"}',
      '{"itemId": "", "accountKey": "guest"}',
    ]) {
      expect(
        () => PushBannerPayload.decode(damaged),
        throwsFormatException,
        reason: damaged,
      );
    }
    final namesNothing = PushBannerPayload.decode('{}')!;
    expect(namesNothing.route, isNull);
    expect(namesNothing.kept, isNull);
  });
}

PushNotificationInboxItem _keptItem(String id) {
  return PushNotificationInboxItem(
    id: id,
    type: NotificationType.sermonPublished,
    title: 'New sermon',
    body: 'A synthetic sermon.',
    receivedAt: DateTime.utc(2026, 7, 14),
    data: const {},
  );
}
