/// Push registration for whoever uses the App. The notification permission
/// is `NotificationPermissionController`'s.
class PushNotificationsState {
  const PushNotificationsState({required this.isRegistered, this.lastError});

  static const initial = PushNotificationsState(isRegistered: false);

  final bool isRegistered;
  final Object? lastError;

  PushNotificationsState copyWith({
    bool? isRegistered,
    Object? lastError,
    bool clearError = false,
  }) {
    return PushNotificationsState(
      isRegistered: isRegistered ?? this.isRegistered,
      lastError: clearError ? null : lastError ?? this.lastError,
    );
  }
}
