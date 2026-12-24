import 'push_backend_inbox_item.dart';

/// A push opened from the system tray: the screen its data names, or null
/// (the handler then opens home), and the member's backend inbox item it
/// names, or null.
typedef OpenedPush = ({String? route, BackendInboxItemRef? backendItem});

/// Opens a push opened from the system tray.
typedef PushNotificationOpenHandler = void Function(OpenedPush push);
typedef PushNotificationTokenRefreshHandler = Future<void> Function(
  String token,
);

class PushNotificationPlatformStartResult {
  const PushNotificationPlatformStartResult({
    required this.supported,
    this.setupError,
  });

  const PushNotificationPlatformStartResult.unsupported({String? setupError})
    : this(supported: false, setupError: setupError);

  final bool supported;
  final String? setupError;
}
