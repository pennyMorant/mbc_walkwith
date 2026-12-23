import '../domain/push_device.dart';

/// This App's notification permission, as [status] says the App last read
/// it.
class NotificationPermissionState {
  const NotificationPermissionState({
    required this.supported,
    this.status,
    this.isAsking = false,
    this.lastError,
  });

  /// The device has a notification permission the App can read and ask for.
  final bool supported;

  /// Null until the App first reads it.
  final PushPermissionStatus? status;

  /// A "turn on" or "turn off" action is under way.
  final bool isAsking;

  /// The last action or read failed; cleared by the next that succeeds.
  final Object? lastError;

  bool get allowsNotifications => status?.allowsNotifications ?? false;

  /// The App read the permission and the system does not show its
  /// notifications, because the App never asked or the person said no.
  bool get blocksNotifications =>
      supported && status != null && !allowsNotifications;

  NotificationPermissionState copyWith({
    PushPermissionStatus? status,
    bool? isAsking,
    Object? lastError,
    bool clearError = false,
  }) {
    return NotificationPermissionState(
      supported: supported,
      status: status ?? this.status,
      isAsking: isAsking ?? this.isAsking,
      lastError: clearError ? null : lastError ?? this.lastError,
    );
  }

  @override
  bool operator ==(Object other) =>
      other is NotificationPermissionState &&
      other.supported == supported &&
      other.status == status &&
      other.isAsking == isAsking &&
      other.lastError == lastError;

  @override
  int get hashCode => Object.hash(supported, status, isAsking, lastError);
}
