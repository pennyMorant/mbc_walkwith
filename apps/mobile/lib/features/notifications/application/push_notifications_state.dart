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
    permissionStatus: 'not_determined',
    isRegistered: false,
    isLoading: false,
  );

  final bool supported;
  final String permissionStatus;
  final bool isRegistered;
  final bool isLoading;
  final Object? lastError;

  bool get permissionGranted =>
      permissionStatus == 'authorized' || permissionStatus == 'provisional';

  PushNotificationsState copyWith({
    bool? supported,
    String? permissionStatus,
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
