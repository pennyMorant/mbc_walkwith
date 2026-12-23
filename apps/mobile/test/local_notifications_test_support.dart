import 'package:flutter/services.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_test/flutter_test.dart';

/// The local notifications plugin, as far as `LocalNotifications` and the
/// push presenter use it. [tap] answers a tap the way the plugin's tap
/// handler would.
class FakeLocalNotificationsPlugin extends Fake
    implements FlutterLocalNotificationsPlugin {
  FakeLocalNotificationsPlugin({
    this.launchPayload,
    this.failingInitializations = 0,
  });

  final String? launchPayload;
  int failingInitializations;
  int initializeCount = 0;
  InitializationSettings? settings;
  DidReceiveNotificationResponseCallback? _onTap;
  final shown = <({String? payload, NotificationDetails? details})>[];

  void tap(String payload) {
    _onTap?.call(
      NotificationResponse(
        notificationResponseType: NotificationResponseType.selectedNotification,
        payload: payload,
      ),
    );
  }

  @override
  Future<bool?> initialize({
    required InitializationSettings settings,
    DidReceiveNotificationResponseCallback? onDidReceiveNotificationResponse,
    DidReceiveBackgroundNotificationResponseCallback?
    onDidReceiveBackgroundNotificationResponse,
  }) async {
    initializeCount += 1;
    if (failingInitializations > 0) {
      failingInitializations -= 1;
      throw PlatformException(code: 'notifications_unavailable');
    }
    this.settings = settings;
    _onTap = onDidReceiveNotificationResponse;
    return true;
  }

  @override
  Future<NotificationAppLaunchDetails?>
  getNotificationAppLaunchDetails() async {
    final payload = launchPayload;
    if (payload == null) {
      return const NotificationAppLaunchDetails(false);
    }
    return NotificationAppLaunchDetails(
      true,
      notificationResponse: NotificationResponse(
        notificationResponseType: NotificationResponseType.selectedNotification,
        payload: payload,
      ),
    );
  }

  @override
  Future<void> show({
    required int id,
    String? title,
    String? body,
    NotificationDetails? notificationDetails,
    String? payload,
  }) async {
    shown.add((payload: payload, details: notificationDetails));
  }

  @override
  T? resolvePlatformSpecificImplementation<
    T extends FlutterLocalNotificationsPlatform
  >() => null;
}
