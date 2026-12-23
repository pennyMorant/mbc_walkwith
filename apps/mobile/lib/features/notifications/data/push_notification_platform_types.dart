/// Opens the screen for a push opened from the system tray: the route its
/// data names, or null when it names none (the handler then opens home).
typedef PushNotificationRouteHandler = void Function(String? route);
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
