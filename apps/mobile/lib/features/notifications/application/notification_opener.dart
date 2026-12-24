import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/platform/local_notifications.dart';
import '../data/push_banner_payload.dart';
import '../data/push_notification_inbox_repository.dart';
import '../domain/notification_route.dart';

final notificationOpenerProvider = Provider<NotificationOpener>((ref) {
  final opener = NotificationOpener(
    notifications: ref.watch(localNotificationsProvider),
    inbox: ref.watch(pushNotificationInboxRepositoryProvider),
    reporter: ref.watch(appErrorReporterProvider),
  );
  ref.onDispose(opener.dispose);
  return opener;
});

/// The one handler for tapped notifications: the reading plan reminder, a
/// push shown while the App was open, a push opened from the system tray,
/// including the ones that launch the App, and an item of the notification
/// inbox.
///
/// The reminder and a push from the system tray open the screen their route
/// names when a notification may open it (`openableNotificationRoute`),
/// otherwise the first tab ([open]): the App was in the background. A tap
/// in the App opens only a screen it names ([openNamed]): the member is in
/// the App, so one that names none leaves the screen as it is. That is a
/// push shown while the App was open, which also marks the item it was kept
/// as read, as a push from the system tray is kept read, and an inbox item.
/// `WalkWithApp` starts it at App start, without Firebase, with
/// `openAppLocation`: a tab is gone to and any other screen pushed over the
/// current one. The push controller hands it the pushes Firebase opens.
class NotificationOpener {
  NotificationOpener({
    required LocalNotifications notifications,
    required PushNotificationInboxRepository inbox,
    required AppErrorReporter reporter,
  }) : _notifications = notifications,
       _inbox = inbox,
       _reporter = reporter;

  final LocalNotifications _notifications;
  final PushNotificationInboxRepository _inbox;
  final AppErrorReporter _reporter;
  void Function(String route)? _navigate;
  String? _waiting;
  StreamSubscription<String>? _taps;
  bool _launchRead = false;

  /// Opens tapped notifications with [navigate] from now on, starts local
  /// notifications, and opens the local notification that launched the App.
  /// A later call starts local notifications again if their start failed.
  Future<void> start(void Function(String route) navigate) async {
    _navigate = navigate;
    if (_waiting case final route?) {
      _waiting = null;
      navigate(route);
    }
    _taps ??= _notifications.taps.listen(_openTapped);
    try {
      await _notifications.initialize();
      if (!_launchRead) {
        _launchRead = true;
        final payload = await _notifications.launchPayload();
        if (payload != null) {
          _openTapped(payload);
        }
      }
    } catch (error, stack) {
      // The App runs on; only taps on local notifications do not open
      // their screen until a later start succeeds.
      _reporter.report(error, stack, context: 'starting local notifications');
    }
  }

  /// Opens the screen a notification tapped while the App was in the
  /// background names, or the first tab. Before [start] the last screen
  /// opened waits for it.
  void open(String? route) => _go(openableNotificationRoute(route));

  /// Opens the screen a tap in the App names when a notification may open
  /// it, and nothing otherwise, not even the first tab.
  void openNamed(String? route) {
    if (openableRouteOrNull(route) case final target?) {
      _go(target);
    }
  }

  void _go(String route) {
    final navigate = _navigate;
    if (navigate == null) {
      _waiting = route;
      return;
    }
    navigate(route);
  }

  /// A tapped local notification: a push shown while the App was open
  /// ([PushBannerPayload]), or the reading plan reminder, whose payload is
  /// its route.
  void _openTapped(String payload) {
    final PushBannerPayload? banner;
    try {
      banner = PushBannerPayload.decode(payload);
    } on FormatException catch (error, stack) {
      // A banner payload the App wrote and can no longer read: the tap
      // opens nothing.
      _reporter.report(error, stack, context: 'opening a tapped notification');
      return;
    }
    if (banner == null) {
      open(payload);
      return;
    }
    if (banner.kept case final kept?) {
      unawaited(_markRead(kept));
    }
    openNamed(banner.route);
  }

  Future<void> _markRead(KeptPush kept) async {
    try {
      await _inbox.markRead(kept.itemId, accountKey: kept.accountKey);
    } catch (error, stack) {
      _reporter.report(
        error,
        stack,
        context: 'marking a tapped notification read',
      );
    }
  }

  void dispose() {
    unawaited(_taps?.cancel());
  }
}
