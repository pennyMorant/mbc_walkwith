import '../data/push_notification_platform_service.dart';
import '../data/push_notification_platform_types.dart';

/// The platform push service (Firebase Messaging and the foreground
/// notification presenter) of `PushNotificationsController`: created when
/// first used, started by the controller's start, and disposed with it.
class PushPlatformStarter {
  PushPlatformStarter(this._create);

  final PushNotificationPlatformService Function() _create;
  PushNotificationPlatformService? _service;
  bool _ready = false;

  PushNotificationPlatformService get service => _service ??= _create();

  /// The service started and supports push on this device, so the device
  /// can register.
  bool get isReady => _ready;

  Future<PushNotificationPlatformStartResult> start({
    required PushNotificationRouteHandler onRoute,
    required PushNotificationTokenRefreshHandler onTokenRefresh,
  }) async {
    final result = await service.start(
      onRoute: onRoute,
      onTokenRefresh: onTokenRefresh,
    );
    _ready = result.supported && service.isReady;
    return result;
  }

  /// Disposes the service if it was created.
  Future<void> dispose() async {
    await _service?.dispose();
  }
}
