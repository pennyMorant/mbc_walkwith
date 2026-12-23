import '../../../core/api/wire_enum.dart';
import '../domain/push_device.dart';

const pushDevicePlatformWire = WireEnum(
  PushDevicePlatform.values,
  _platformWireName,
);

String _platformWireName(PushDevicePlatform platform) => switch (platform) {
  PushDevicePlatform.ios => 'ios',
  PushDevicePlatform.android => 'android',
};

const pushDeviceProviderWire = WireEnum(
  PushDeviceProvider.values,
  _providerWireName,
);

String _providerWireName(PushDeviceProvider provider) => switch (provider) {
  PushDeviceProvider.fcm => 'fcm',
};

const pushPermissionStatusWire = WireEnum(
  PushPermissionStatus.values,
  _permissionStatusWireName,
);

String _permissionStatusWireName(PushPermissionStatus status) =>
    switch (status) {
      PushPermissionStatus.authorized => 'authorized',
      PushPermissionStatus.denied => 'denied',
      PushPermissionStatus.provisional => 'provisional',
      PushPermissionStatus.notDetermined => 'not_determined',
    };
