import 'notification_route.dart';
import 'notification_type.dart';

/// One notification in the inbox: a member's backend inbox item, or a push
/// this device kept.
class PushNotificationInboxItem {
  const PushNotificationInboxItem({
    required this.id,
    required this.type,
    required this.title,
    required this.body,
    required this.receivedAt,
    required this.data,
    this.route,
    this.readAt,
  });

  final String id;
  final NotificationType type;
  final String title;
  final String body;

  /// The route the backend sent, a hint only: see [targetRoute].
  final String? route;
  final DateTime receivedAt;
  final DateTime? readAt;
  final Map<String, String> data;

  bool get isRead => readAt != null;

  /// The App screen this notification opens, or null when it names none.
  String? get targetRoute =>
      notificationTargetRoute(type: type, data: data, route: route);

  PushNotificationInboxItem copyWith({DateTime? readAt}) {
    return PushNotificationInboxItem(
      id: id,
      type: type,
      title: title,
      body: body,
      route: route,
      receivedAt: receivedAt,
      readAt: readAt ?? this.readAt,
      data: data,
    );
  }
}
