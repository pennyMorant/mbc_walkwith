import '../data/push_notification_platform_service.dart';
import '../data/push_notification_platform_types.dart';

/// The platform push service (Firebase Messaging and the foreground
/// notification presenter) of `PushNotificationsController`: created when
/// first used, started by the controller's start, and disposed with it.
///
/// A start that throws, for example when the notification presenter cannot
/// initialize, is not kept: [ensureStarted] starts the service again, so the
/// next resume or registration recovers. A device without push support
/// (Firebase not configured) is not started again.
class PushPlatformStarter {
  PushPlatformStarter(this._create);

  final PushNotificationPlatformService Function() _create;
  PushNotificationPlatformService? _service;
  ({
    PushNotificationOpenHandler onOpened,
    PushNotificationTokenRefreshHandler onTokenRefresh,
  })?
  _handlers;
  Future<PushNotificationPlatformStartResult>? _start;
  bool _ready = false;

  PushNotificationPlatformService get service => _service ??= _create();

  /// The service started and supports push on this device, so the device
  /// can register.
  bool get isReady => _ready;

  /// Starts the service with these handlers, which later starts reuse.
  Future<PushNotificationPlatformStartResult> start({
    required PushNotificationOpenHandler onOpened,
    required PushNotificationTokenRefreshHandler onTokenRefresh,
  }) {
    _handlers = (onOpened: onOpened, onTokenRefresh: onTokenRefresh);
    return _startOnce();
  }

  /// Starts the service again when its last start threw, waits for a start
  /// under way, and returns the result. Null before [start] ran.
  Future<PushNotificationPlatformStartResult?> ensureStarted() async {
    if (_handlers == null) {
      return null;
    }
    return _startOnce();
  }

  Future<PushNotificationPlatformStartResult> _startOnce() async {
    final handlers = _handlers!;
    final start = _start ??= service.start(
      onOpened: handlers.onOpened,
      onTokenRefresh: handlers.onTokenRefresh,
    );
    try {
      final result = await start;
      _ready = result.supported && service.isReady;
      return result;
    } catch (_) {
      // Rethrown for the caller to record; the next start tries again.
      if (identical(_start, start)) {
        _start = null;
      }
      rethrow;
    }
  }

  /// Disposes the service if it was created.
  Future<void> dispose() async {
    await _service?.dispose();
  }
}
