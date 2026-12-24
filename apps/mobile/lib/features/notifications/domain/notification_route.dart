import '../../../app/app_routes.dart';
import 'notification_type.dart';

/// Where a push opened from the system tray, or the reading plan reminder,
/// goes when it names no screen the App opens for notifications: the App's
/// first tab.
const notificationHomeRoute = AppRoutePaths.study;

/// The App screens a notification may open, as [AppRoutePaths] patterns. A
/// route from the backend or a notification payload that matches none of
/// them, such as a sign-in or giving screen or a path the App does not have,
/// is not opened.
const _openablePatterns = [
  AppRoutePaths.study,
  AppRoutePaths.sermons,
  AppRoutePaths.sermonDetail,
  AppRoutePaths.life,
  AppRoutePaths.lifePostDetail,
  AppRoutePaths.mine,
  AppRoutePaths.myReadingPlans,
  AppRoutePaths.notifications,
];

/// The screen a notification of [type] with [data] opens, or null when it
/// names none.
///
/// The App owns this table: the type and its ids decide (`sermonId` opens
/// that sermon, `lifePostId` that post). The backend's [route] counts only
/// for a type this table has no screen for, and only when it is openable.
String? notificationTargetRoute({
  required NotificationType? type,
  required Map<String, String> data,
  String? route,
}) {
  return _routeForType(type, data) ?? openableRouteOrNull(route);
}

/// [route] when a notification may open it, otherwise
/// [notificationHomeRoute]: a notification tapped while the App was in the
/// background opens a screen.
String openableNotificationRoute(String? route) {
  return openableRouteOrNull(route) ?? notificationHomeRoute;
}

/// [route] when it is a path of one of the screens a notification may open,
/// with no scheme, host, query or fragment; otherwise null. A path whose
/// percent escapes are not UTF-8 cannot be decoded, so it is not opened.
String? openableRouteOrNull(String? route) {
  if (route == null || !route.startsWith('/')) return null;
  final uri = Uri.tryParse(route);
  if (uri == null ||
      uri.hasScheme ||
      uri.hasAuthority ||
      uri.hasQuery ||
      uri.hasFragment) {
    return null;
  }
  final List<String> segments;
  try {
    segments = uri.pathSegments;
  } on FormatException {
    return null;
  }
  for (final pattern in _openablePatterns) {
    if (_matches(pattern, segments)) return route;
  }
  return null;
}

String? _routeForType(NotificationType? type, Map<String, String> data) {
  return switch (type) {
    NotificationType.sermonPublished => _withId(
      AppRoutePaths.sermonDetail,
      data['sermonId'],
    ),
    NotificationType.lifePostPublished => _withId(
      AppRoutePaths.lifePostDetail,
      data['lifePostId'] ?? data['targetId'],
    ),
    NotificationType.weeklyBulletinPublished =>
      _withId(
            AppRoutePaths.lifePostDetail,
            data['lifePostId'] ?? data['targetId'],
          ) ??
          AppRoutePaths.life,
    // Prayer pushes stay generic: they open Life, never a request.
    NotificationType.prayerUpdatePublished => AppRoutePaths.life,
    null => null,
  };
}

/// [pattern] with its one `:id` segment set to [id], or null without an id.
String? _withId(String pattern, String? id) {
  final value = id?.trim();
  if (value == null || value.isEmpty) return null;
  return pattern.replaceFirst(
    RegExp(r':[A-Za-z]+'),
    Uri.encodeComponent(value),
  );
}

bool _matches(String pattern, List<String> segments) {
  final parts = Uri.parse(pattern).pathSegments;
  if (parts.length != segments.length) return false;
  for (var i = 0; i < parts.length; i++) {
    final segment = segments[i];
    if (segment.isEmpty || segment == '.' || segment == '..') return false;
    if (!parts[i].startsWith(':') && parts[i] != segment) return false;
  }
  return true;
}
