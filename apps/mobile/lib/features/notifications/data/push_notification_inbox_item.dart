import 'package:firebase_messaging/firebase_messaging.dart';

import 'push_notification_route.dart';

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
  final String type;
  final String title;
  final String body;
  final String? route;
  final DateTime receivedAt;
  final DateTime? readAt;
  final Map<String, String> data;

  bool get isRead => readAt != null;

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

  factory PushNotificationInboxItem.fromJson(Map<String, Object?> json) {
    return PushNotificationInboxItem(
      id: json['id'] as String? ?? '',
      type: json['type'] as String? ?? 'church_update',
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

  factory PushNotificationInboxItem.fromMemberNotificationJson(
    Map<String, Object?> json,
  ) {
    _readMemberString(json, 'messageId', allowEmpty: false);
    final createdAt = _readMemberDateTime(json, 'createdAt');
    final readAt = _readMemberNullableDateTime(json, 'readAt');
    _readMemberNullableDateTime(json, 'archivedAt');
    return PushNotificationInboxItem(
      id: _readMemberString(json, 'id', allowEmpty: false),
      type: _readMemberString(json, 'type', allowEmpty: false),
      title: _readMemberString(json, 'title'),
      body: _readMemberString(json, 'body'),
      route: _readMemberNullableString(json, 'route'),
      receivedAt: createdAt,
      readAt: readAt,
      data: _readMemberStringMap(json, 'data'),
    );
  }

  static PushNotificationInboxItem? fromRemoteMessage(
    RemoteMessage message, {
    required bool markRead,
  }) {
    final data = message.data.map(
      (key, value) => MapEntry(key, value.toString()),
    );
    final title = message.notification?.title ?? data['title'];
    final body = message.notification?.body ?? data['body'];
    if (title == null ||
        title.trim().isEmpty ||
        body == null ||
        body.trim().isEmpty) {
      return null;
    }
    final now = DateTime.now().toUtc();
    final id =
        message.messageId ??
        data['messageId'] ??
        '${data['type'] ?? 'church_update'}:${data['targetId'] ?? data['lifePostId'] ?? data['sermonId'] ?? now.toIso8601String()}';
    return PushNotificationInboxItem(
      id: id,
      type: data['type'] ?? 'church_update',
      title: title.trim(),
      body: body.trim(),
      route: routeFromPushData(data),
      receivedAt: message.sentTime?.toUtc() ?? now,
      readAt: markRead ? now : null,
      data: data,
    );
  }

  Map<String, Object?> toJson() {
    return {
      'id': id,
      'type': type,
      'title': title,
      'body': body,
      'route': route,
      'receivedAt': receivedAt.toIso8601String(),
      'readAt': readAt?.toIso8601String(),
      'data': data,
    };
  }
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
