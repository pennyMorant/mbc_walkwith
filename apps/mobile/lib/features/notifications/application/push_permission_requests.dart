import 'package:shared_preferences/shared_preferences.dart';

import '../data/system_notification_permission_service.dart';

/// Whether a system notification permission status lets this device show
/// pushes.
bool allowsPushNotifications(String permissionStatus) {
  return permissionStatus == 'authorized' || permissionStatus == 'provisional';
}

/// The App asks for notification permission by itself once per install: on
/// the first start that finds notifications not allowed yet. After that only
/// the person's own request asks again.
class PushPermissionRequests {
  const PushPermissionRequests({
    required SystemNotificationPermissionService permissions,
    required SharedPreferences preferences,
  }) : _permissions = permissions,
       _preferences = preferences;

  static const _askedKey = 'push_notification_permission_requested_once';

  final SystemNotificationPermissionService _permissions;
  final SharedPreferences _preferences;

  /// Asks unless the App asked before or notifications are already allowed.
  /// [onStatus] receives each status read, so the caller's state follows.
  Future<void> askOnFirstStart(void Function(String status) onStatus) async {
    if (!_permissions.isSupported || _preferences.getBool(_askedKey) == true) {
      return;
    }
    final currentStatus = await _permissions.currentStatus();
    onStatus(currentStatus);
    if (!allowsPushNotifications(currentStatus)) {
      onStatus(await _permissions.requestStatus());
    }
    await _preferences.setBool(_askedKey, true);
  }

  /// The person asked: the first start will not ask again.
  Future<String> askNow() async {
    await _preferences.setBool(_askedKey, true);
    return _permissions.requestStatus();
  }
}
