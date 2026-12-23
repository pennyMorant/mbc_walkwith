/// `pushDevicePlatformSchema` in `packages/api_contracts`.
enum PushDevicePlatform { ios, android }

/// `pushDeviceProviderSchema` in `packages/api_contracts`.
enum PushDeviceProvider { fcm }

/// `pushPermissionStatusSchema` in `packages/api_contracts`: the device's
/// notification permission, as the App reports it when it registers.
enum PushPermissionStatus {
  authorized,
  denied,
  provisional,
  notDetermined;

  /// The system shows this App's notifications, fully or provisionally.
  bool get allowsNotifications => switch (this) {
    PushPermissionStatus.authorized || PushPermissionStatus.provisional => true,
    PushPermissionStatus.denied || PushPermissionStatus.notDetermined => false,
  };
}
