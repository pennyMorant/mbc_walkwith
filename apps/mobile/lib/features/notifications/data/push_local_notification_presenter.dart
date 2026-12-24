import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';

import '../../../core/platform/local_notifications.dart';
import '../domain/notification_route.dart';
import 'push_banner_payload.dart';
import 'push_notification_inbox_repository.dart';
import 'push_notification_route.dart';

/// Shows a push that arrives while the App is open as a local notification.
///
/// It does not initialize the plugin: `LocalNotifications` does at App
/// start, and `NotificationOpener` handles a tap on it from its
/// [PushBannerPayload].
class PushLocalNotificationPresenter {
  PushLocalNotificationPresenter({
    FlutterLocalNotificationsPlugin? localNotifications,
  }) : _localNotifications =
           localNotifications ?? FlutterLocalNotificationsPlugin();

  static const _channelId = 'church_updates';
  static const _channelName = 'Church Updates';

  /// The status-bar icon for push notifications shown while the App is
  /// open: the launcher's monochrome layer, as for the reading plan reminder
  /// and the media notification.
  static const androidIcon = LocalNotifications.androidIcon;

  final FlutterLocalNotificationsPlugin _localNotifications;

  Future<void> createChannel() async {
    const channel = AndroidNotificationChannel(
      _channelId,
      _channelName,
      description: 'Push notifications for church updates',
      importance: Importance.high,
    );
    await _localNotifications
        .resolvePlatformSpecificImplementation<
          AndroidFlutterLocalNotificationsPlugin
        >()
        ?.createNotificationChannel(channel);
  }

  /// Shows [message], [kept] in the local inbox or not kept (null).
  Future<void> showForegroundNotification(
    RemoteMessage message, {
    RecordedPushNotification? kept,
  }) async {
    final notification = message.notification;
    final title = notification?.title;
    final body = notification?.body;
    if (title == null || body == null) {
      return;
    }

    await _localNotifications.show(
      id: message.hashCode,
      title: title,
      body: body,
      notificationDetails: const NotificationDetails(
        android: AndroidNotificationDetails(
          _channelId,
          _channelName,
          icon: androidIcon,
          importance: Importance.high,
          priority: Priority.high,
        ),
        iOS: DarwinNotificationDetails(),
      ),
      payload: PushBannerPayload(
        // A tapped notification always opens a screen, the first tab at
        // least.
        route: openableNotificationRoute(
          routeFromPushData(
            message.data.map((key, value) => MapEntry(key, value.toString())),
          ),
        ),
        kept: kept == null
            ? null
            : (accountKey: kept.accountKey, itemId: kept.item.id),
      ).encode(),
    );
  }
}
