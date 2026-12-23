import 'dart:async';

import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// The App's local notification capability: the one place that initializes
/// `FlutterLocalNotificationsPlugin`.
///
/// The plugin is one object per App, and its `initialize` replaces the tap
/// handler, so nothing else initializes it. The reading plan reminder and
/// pushes shown while the App is open only create their channel and show or
/// schedule. It starts at App start whether or not Firebase is configured.
final localNotificationsProvider = Provider<LocalNotifications>((ref) {
  final notifications = LocalNotifications();
  ref.onDispose(notifications.dispose);
  return notifications;
});

class LocalNotifications {
  LocalNotifications({FlutterLocalNotificationsPlugin? plugin})
    : _plugin = plugin ?? FlutterLocalNotificationsPlugin();

  /// The default status-bar icon: the launcher's monochrome layer. The
  /// adaptive `@mipmap/ic_launcher` shows as a blob, and Android 8.0 fails to
  /// post it. `res/raw/keep.xml` keeps it in release builds.
  static const androidIcon = '@drawable/ic_launcher_monochrome';

  final FlutterLocalNotificationsPlugin _plugin;
  final _taps = StreamController<String>.broadcast();
  Future<void>? _initialization;

  /// The payload of each notification tapped while the App runs, once
  /// [initialize] has run. A tap that launches the App comes from
  /// [launchPayload] instead.
  Stream<String> get taps => _taps.stream;

  /// Initializes the plugin and installs the tap handler, once; calls while
  /// it runs share it. A failed start is not kept, so the next call tries
  /// again.
  Future<void> initialize() {
    final initialization = _initialization ??= _initialize();
    return initialization.catchError((Object error, StackTrace stack) {
      if (identical(_initialization, initialization)) {
        _initialization = null;
      }
      Error.throwWithStackTrace(error, stack);
    });
  }

  /// The payload of the notification whose tap launched the App, or null
  /// when the App was not launched from one (a cold start).
  Future<String?> launchPayload() async {
    final details = await _plugin.getNotificationAppLaunchDetails();
    if (details == null || !details.didNotificationLaunchApp) {
      return null;
    }
    return _payloadOf(details.notificationResponse);
  }

  void dispose() {
    unawaited(_taps.close());
  }

  Future<void> _initialize() async {
    await _plugin.initialize(
      settings: const InitializationSettings(
        android: AndroidInitializationSettings(androidIcon),
        iOS: DarwinInitializationSettings(
          // The App asks through NotificationPermissionController.
          requestAlertPermission: false,
          requestBadgePermission: false,
          requestSoundPermission: false,
        ),
      ),
      onDidReceiveNotificationResponse: (response) {
        final payload = _payloadOf(response);
        if (payload != null && !_taps.isClosed) {
          _taps.add(payload);
        }
      },
    );
  }
}

String? _payloadOf(NotificationResponse? response) {
  final payload = response?.payload;
  return payload == null || payload.isEmpty ? null : payload;
}
