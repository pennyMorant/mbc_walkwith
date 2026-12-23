import 'package:firebase_messaging/firebase_messaging.dart';

import '../domain/push_notification_inbox_item.dart';
import 'notification_type_wire.dart';

/// Reads one item of the member inbox API (`memberNotificationItemSchema`).
/// Every field is checked: a malformed item throws [FormatException].
PushNotificationInboxItem memberNotificationItemFromJson(
  Map<String, Object?> json,
) {
  _readMemberString(json, 'messageId', allowEmpty: false);
  final createdAt = _readMemberDateTime(json, 'createdAt');
  final readAt = _readMemberNullableDateTime(json, 'readAt');
  _readMemberNullableDateTime(json, 'archivedAt');
  return PushNotificationInboxItem(
    id: _readMemberString(json, 'id', allowEmpty: false),
    type: notificationTypeWire.read(json, 'type'),
    title: _readMemberString(json, 'title'),
    body: _readMemberString(json, 'body'),
    route: _readMemberNullableString(json, 'route'),
    receivedAt: createdAt,
    readAt: readAt,
    data: _readMemberStringMap(json, 'data'),
  );
}

/// A push this device keeps, from its FCM [message]; null when the message
/// has no title or body or its type is not a contract type. It is still
/// opened from its data (`routeFromPushData`), only not kept.
PushNotificationInboxItem? inboxItemFromRemoteMessage(
  RemoteMessage message, {
  required bool markRead,
}) {
  final data = message.data.map(
    (key, value) => MapEntry(key, value.toString()),
  );
  final title = message.notification?.title ?? data['title'];
  final body = message.notification?.body ?? data['body'];
  final type = pushNotificationTypeOrNull(data['type']);
  if (title == null ||
      title.trim().isEmpty ||
      body == null ||
      body.trim().isEmpty ||
      type == null) {
    return null;
  }
  final now = DateTime.now().toUtc();
  final id =
      message.messageId ??
      data['messageId'] ??
      '${data['type']}:${data['targetId'] ?? data['lifePostId'] ?? data['sermonId'] ?? now.toIso8601String()}';
  return PushNotificationInboxItem(
    id: id,
    type: type,
    title: title.trim(),
    body: body.trim(),
    route: data['route'],
    receivedAt: message.sentTime?.toUtc() ?? now,
    readAt: markRead ? now : null,
    data: data,
  );
}

/// A kept push as the local inbox stores it.
Map<String, Object?> storedInboxItemToJson(PushNotificationInboxItem item) {
  return {
    'id': item.id,
    'type': notificationTypeWire.wireName(item.type),
    'title': item.title,
    'body': item.body,
    'route': item.route,
    'receivedAt': item.receivedAt.toIso8601String(),
    'readAt': item.readAt?.toIso8601String(),
    'data': item.data,
  };
}

/// Reads a kept push back. A damaged entry, including one whose type is not
/// a contract type, throws; the local inbox skips it.
PushNotificationInboxItem storedInboxItemFromJson(Map<String, Object?> json) {
  return PushNotificationInboxItem(
    id: json['id'] as String? ?? '',
    type: notificationTypeWire.read(json, 'type'),
    title: json['title'] as String? ?? '',
    body: json['body'] as String? ?? '',
    route: json['route'] as String?,
    receivedAt:
        DateTime.tryParse(json['receivedAt'] as String? ?? '') ??
        DateTime.fromMillisecondsSinceEpoch(0, isUtc: true),
    readAt: DateTime.tryParse(json['readAt'] as String? ?? ''),
    data: _stringMap(json['data']),
  );
}

Map<String, String> _stringMap(Object? value) {
  if (value is Map<String, Object?>) {
    return value.map((key, value) => MapEntry(key, value?.toString() ?? ''));
  }
  if (value is Map) {
    return value.map(
      (key, value) => MapEntry(key.toString(), value?.toString() ?? ''),
    );
  }
  return const {};
}

String _readMemberString(
  Map<String, Object?> json,
  String key, {
  bool allowEmpty = true,
}) {
  final value = json[key];
  if (value is! String || (!allowEmpty && value.trim().isEmpty)) {
    throw FormatException('Member notification $key must be a string.');
  }
  return value;
}

String? _readMemberNullableString(Map<String, Object?> json, String key) {
  final value = json[key];
  if (value == null) return null;
  if (value is! String) {
    throw FormatException('Member notification $key must be null or a string.');
  }
  return value;
}

DateTime _readMemberDateTime(Map<String, Object?> json, String key) {
  final value = _readMemberString(json, key, allowEmpty: false);
  final parsed = DateTime.tryParse(value);
  if (parsed == null) {
    throw FormatException('Member notification $key must be an ISO date-time.');
  }
  return parsed;
}

DateTime? _readMemberNullableDateTime(Map<String, Object?> json, String key) {
  if (json[key] == null) return null;
  return _readMemberDateTime(json, key);
}

Map<String, String> _readMemberStringMap(
  Map<String, Object?> json,
  String key,
) {
  final value = json[key];
  if (value is! Map<String, Object?> ||
      value.values.any((item) => item is! String)) {
    throw FormatException(
      'Member notification $key must contain string values.',
    );
  }
  return value.cast<String, String>();
}
