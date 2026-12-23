import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/platform/local_notifications.dart';
import '../domain/notification_route.dart';

final notificationOpenerProvider = Provider<NotificationOpener>((ref) {
  final opener = NotificationOpener(
    notifications: ref.watch(localNotificationsProvider),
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
/// Each opens the screen its route names when a notification may open it
/// (`openableNotificationRoute`), otherwise the first tab. `WalkWithApp`
/// starts it at App start, without Firebase, with `openAppLocation`: a tab is
/// gone to and any other screen pushed over the current one. The push
/// controller hands it the pushes Firebase opens.
class NotificationOpener {
  NotificationOpener({
    required LocalNotifications notifications,
    required AppErrorReporter reporter,
  }) : _notifications = notifications,
       _reporter = reporter;

  final LocalNotifications _notifications;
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
    _taps ??= _notifications.taps.listen(open);
    try {
      await _notifications.initialize();
      if (!_launchRead) {
        _launchRead = true;
        final payload = await _notifications.launchPayload();
        if (payload != null) {
          open(payload);
        }
      }
    } catch (error, stack) {
      // The App runs on; only taps on local notifications do not open
      // their screen until a later start succeeds.
      _reporter.report(error, stack, context: 'starting local notifications');
    }
  }

  /// Opens the screen for a tapped notification that names [route]. Before
  /// [start] the last one waits for it.
  void open(String? route) {
    final target = openableNotificationRoute(route);
    final navigate = _navigate;
    if (navigate == null) {
      _waiting = target;
      return;
    }
    navigate(target);
  }

  void dispose() {
    unawaited(_taps?.cancel());
  }
}
