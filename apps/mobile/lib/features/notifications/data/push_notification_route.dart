import '../domain/notification_route.dart';
import 'notification_type_wire.dart';

/// The App screen a push with FCM [data] opens, or null when it names none.
///
/// Read from the raw data, not the inbox item: a push the inbox does not
/// keep (another account's, or a type this App does not know) still opens
/// its screen, or home.
String? routeFromPushData(Map<String, String> data) {
  return notificationTargetRoute(
    type: pushNotificationTypeOrNull(data['type']),
    data: data,
    route: data['route'],
  );
}
