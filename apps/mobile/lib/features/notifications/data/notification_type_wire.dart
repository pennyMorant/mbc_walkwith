import '../../../core/api/wire_enum.dart';
import '../domain/notification_type.dart';

const notificationTypeWire = WireEnum(
  NotificationType.values,
  _notificationTypeWireName,
);

String _notificationTypeWireName(NotificationType type) => switch (type) {
  NotificationType.sermonPublished => 'sermon_published',
  NotificationType.lifePostPublished => 'life_post_published',
  NotificationType.weeklyBulletinPublished => 'weekly_bulletin_published',
  NotificationType.prayerUpdatePublished => 'prayer_update_published',
};

/// The type a push names in its FCM data, or null when it names none or one
/// this App does not know. A push is not a response the App can fail: one it
/// cannot read is not kept, but it still opens a screen.
NotificationType? pushNotificationTypeOrNull(String? wireName) {
  if (wireName == null) return null;
  try {
    return notificationTypeWire.parse(wireName, field: 'type');
  } on FormatException {
    // Unknown to this App; see the doc comment.
    return null;
  }
}
