import '../domain/push_device.dart';

class PushNotificationsState {
  const PushNotificationsState({
    required this.supported,
    required this.permissionStatus,
    required this.isRegistered,
    required this.isLoading,
    this.lastError,
  });

  static const initial = PushNotificationsState(
    supported: true,
    permissionStatus: PushPermissionStatus.notDetermined,
    isRegistered: false,
    isLoading: false,
  );

  final bool supported;
  final PushPermissionStatus permissionStatus;
  final bool isRegistered;
  final bool isLoading;
  final Object? lastError;

  bool get permissionGranted => permissionStatus.allowsNotifications;

  PushNotificationsState copyWith({
    bool? supported,
    PushPermissionStatus? permissionStatus,
    bool? isRegistered,
    bool? isLoading,
    Object? lastError,
    bool clearError = false,
  }) {
    return PushNotificationsState(
      supported: supported ?? this.supported,
      permissionStatus: permissionStatus ?? this.permissionStatus,
      isRegistered: isRegistered ?? this.isRegistered,
      isLoading: isLoading ?? this.isLoading,
      lastError: clearError ? null : lastError ?? this.lastError,
    );
  }
}
