import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/notifications/application/push_notifications_state.dart';
import 'package:mbc_walkwith/features/notifications/data/push_device_wire.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_repository.dart';
import 'package:mbc_walkwith/features/notifications/domain/push_device.dart';

import 'wire_enum_checks.dart';

void main() {
  test('wires match the push device contract', () {
    expectWireContract(pushDevicePlatformWire, const {
      'ios': PushDevicePlatform.ios,
      'android': PushDevicePlatform.android,
    });
    expectWireContract(pushDeviceProviderWire, const {
      'fcm': PushDeviceProvider.fcm,
    });
    expectWireContract(pushPermissionStatusWire, const {
      'authorized': PushPermissionStatus.authorized,
      'denied': PushPermissionStatus.denied,
      'provisional': PushPermissionStatus.provisional,
      'not_determined': PushPermissionStatus.notDetermined,
    });
  });

  test('only authorized and provisional permissions allow notifications', () {
    const allowed = {
      PushPermissionStatus.authorized,
      PushPermissionStatus.provisional,
    };
    for (final status in PushPermissionStatus.values) {
      expect(
        status.allowsNotifications,
        allowed.contains(status),
        reason: status.name,
      );
      expect(
        PushNotificationsState.initial
            .copyWith(permissionStatus: status)
            .permissionGranted,
        allowed.contains(status),
        reason: status.name,
      );
    }
    expect(PushNotificationsState.initial.permissionGranted, isFalse);
  });

  test('registration payload sends contract wire names', () {
    const payload = PushDeviceRegistrationPayload(
      installationId: 'install-1',
      platform: PushDevicePlatform.android,
      provider: PushDeviceProvider.fcm,
      pushToken: 'token-synthetic-abcdefghijklmnop',
      permissionStatus: PushPermissionStatus.notDetermined,
      locale: 'en',
    );

    expect(payload.toJson(), {
      'installationId': 'install-1',
      'platform': 'android',
      'provider': 'fcm',
      'pushToken': 'token-synthetic-abcdefghijklmnop',
      'permissionStatus': 'not_determined',
      'locale': 'en',
    });
  });
}
