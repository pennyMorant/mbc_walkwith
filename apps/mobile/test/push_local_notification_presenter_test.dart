import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/app/app_routes.dart';
import 'package:mbc_walkwith/features/notifications/data/push_local_notification_presenter.dart';

import 'local_notifications_test_support.dart';

void main() {
  test('a push shown while the App is open carries the screen it opens and '
      'the monochrome status-bar icon', () async {
    final plugin = FakeLocalNotificationsPlugin();
    final presenter = PushLocalNotificationPresenter(
      localNotifications: plugin,
    );

    await presenter.createChannel();
    await presenter.showForegroundNotification(
      const RemoteMessage(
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
    );

    // The presenter never initializes the plugin: that would replace the
    // tap handler LocalNotifications installs.
    expect(plugin.initializeCount, 0);
    expect(plugin.shown.single.payload, '/sermons/sermon-1');
    expect(
      plugin.shown.single.details!.android!.icon,
      '@drawable/ic_launcher_monochrome',
    );
  });

  test('a push that names no screen opens the first tab', () async {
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

    // The tap handler drops a notification without a payload.
    expect(plugin.shown.single.payload, AppRoutePaths.study);
  });
}
