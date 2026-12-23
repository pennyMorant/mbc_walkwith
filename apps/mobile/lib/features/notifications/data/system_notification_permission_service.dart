import 'package:app_settings/app_settings.dart' as device_settings;
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../domain/push_device.dart';

final systemNotificationPermissionServiceProvider =
    Provider<SystemNotificationPermissionService>(
      (ref) => LocalSystemNotificationPermissionService(),
    );

abstract class SystemNotificationPermissionService {
  bool get isSupported;

  Future<PushPermissionStatus> currentStatus();

  Future<PushPermissionStatus> requestStatus();

  Future<void> openSettings();
}

class LocalSystemNotificationPermissionService
    implements SystemNotificationPermissionService {
  LocalSystemNotificationPermissionService({
    FlutterLocalNotificationsPlugin? localNotifications,
  }) : _localNotifications =
           localNotifications ?? FlutterLocalNotificationsPlugin();

  final FlutterLocalNotificationsPlugin _localNotifications;

  @override
  bool get isSupported =>
      !kIsWeb &&
      (defaultTargetPlatform == TargetPlatform.android ||
          defaultTargetPlatform == TargetPlatform.iOS);

  @override
  Future<PushPermissionStatus> currentStatus() async {
    if (!isSupported) {
      return PushPermissionStatus.notDetermined;
    }
    if (defaultTargetPlatform == TargetPlatform.android) {
      final enabled = await _localNotifications
          .resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin
          >()
          ?.areNotificationsEnabled();
      return _grantedStatus(enabled);
    }
    final options = await _localNotifications
        .resolvePlatformSpecificImplementation<
          IOSFlutterLocalNotificationsPlugin
        >()
        ?.checkPermissions();
    if (options?.isProvisionalEnabled == true) {
      return PushPermissionStatus.provisional;
    }
    return _grantedStatus(options?.isEnabled);
  }

  @override
  Future<PushPermissionStatus> requestStatus() async {
    if (!isSupported) {
      return PushPermissionStatus.notDetermined;
    }
    if (defaultTargetPlatform == TargetPlatform.android) {
      final granted = await _localNotifications
          .resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin
          >()
          ?.requestNotificationsPermission();
      return _grantedStatus(granted);
    }
    final granted = await _localNotifications
        .resolvePlatformSpecificImplementation<
          IOSFlutterLocalNotificationsPlugin
        >()
        ?.requestPermissions(alert: true, badge: true, sound: true);
    return _grantedStatus(granted);
  }

  @override
  Future<void> openSettings() {
    return device_settings.AppSettings.openAppSettings(
      type: device_settings.AppSettingsType.notification,
    );
  }
}

PushPermissionStatus _grantedStatus(bool? granted) {
  return granted == true
      ? PushPermissionStatus.authorized
      : PushPermissionStatus.denied;
}
