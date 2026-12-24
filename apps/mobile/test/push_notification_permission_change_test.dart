import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/notifications/application/notification_permission_controller.dart';
import 'package:mbc_walkwith/features/notifications/application/push_notifications_controller.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_platform_service.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_platform_types.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_repository.dart';
import 'package:mbc_walkwith/features/notifications/data/system_notification_permission_service.dart';
import 'package:mbc_walkwith/features/notifications/domain/push_device.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';
import 'notification_permission_test_support.dart';

/// Push registration follows the permission as the App reads it on a return
/// to the foreground.
void main() {
  test('notifications turned off in the system settings unregister on the '
      'return to the App and clear the last failure', () async {
    final permissions = FakeNotificationPermissions();
    final (:container, :backend) = await _start(permissions);
    expect(backend.guestUpserts, 1);
    expect(_push(container).isRegistered, isTrue);

    // A locale change whose registration failed.
    backend.failNextUpsert = true;
    await container
        .read(pushNotificationsControllerProvider.notifier)
        .syncCurrentSession();
    expect(_push(container).lastError, isNotNull);

    permissions.status = PushPermissionStatus.denied;
    await container.read(notificationPermissionProvider.notifier).refresh();
    await pumpEventQueue();

    expect(
      container.read(notificationPermissionProvider).blocksNotifications,
      isTrue,
    );
    expect(_push(container).isRegistered, isFalse);
    expect(_push(container).lastError, isNull);
    expect(backend.guestUpserts, 1);
  });

  test('provisional notifications (iOS) count as allowed and register with '
      'that status', () async {
    final permissions = FakeNotificationPermissions(
      status: PushPermissionStatus.provisional,
    );
    final (:container, :backend) = await _start(permissions);

    final permission = container.read(notificationPermissionProvider);
    expect(permission.status, PushPermissionStatus.provisional);
    expect(permission.allowsNotifications, isTrue);
    expect(permission.blocksNotifications, isFalse);
    // Allowed already, so the first start does not prompt.
    expect(permissions.requestCount, 0);
    expect(backend.guestUpserts, 1);
    expect(backend.lastStatus, PushPermissionStatus.provisional);
    expect(_push(container).isRegistered, isTrue);
  });
}

PushNotificationsState _push(ProviderContainer container) =>
    container.read(pushNotificationsControllerProvider);

/// The App's start: the first-start ask, then the push service.
Future<({ProviderContainer container, _Backend backend})> _start(
  FakeNotificationPermissions permissions,
) async {
  SharedPreferences.setMockInitialValues({});
  final preferences = await SharedPreferences.getInstance();
  final backend = _Backend();
  final container = ProviderContainer.test(
    overrides: [
      appConfigProvider.overrideWithValue(_config),
      appErrorReporterProvider.overrideWithValue(
        LocalAppErrorReporter(logToConsole: false),
      ),
      memberSessionOverride(null),
      sharedPreferencesProvider.overrideWithValue(preferences),
      systemNotificationPermissionServiceProvider.overrideWithValue(
        permissions,
      ),
      pushNotificationPlatformServiceProvider.overrideWithValue(_Platform()),
      pushNotificationRepositoryProvider.overrideWithValue(backend),
    ],
  );
  await container
      .read(notificationPermissionProvider.notifier)
      .askOnFirstStart();
  await container.read(pushNotificationsControllerProvider.notifier).start();
  return (container: container, backend: backend);
}

class _Backend extends PushNotificationRepository {
  _Backend() : super(apiClient: ApiClient(config: _config));

  int guestUpserts = 0;
  PushPermissionStatus? lastStatus;
  bool failNextUpsert = false;

  @override
  Future<void> upsertGuestDevice({
    required PushDeviceRegistrationPayload payload,
  }) async {
    if (failNextUpsert) {
      failNextUpsert = false;
      throw StateError('registration failed');
    }
    guestUpserts += 1;
    lastStatus = payload.permissionStatus;
  }
}

class _Platform implements PushNotificationPlatformService {
  @override
  bool get isReady => true;

  @override
  Future<PushNotificationPlatformStartResult> start({
    required PushNotificationOpenHandler onOpened,
    required PushNotificationTokenRefreshHandler onTokenRefresh,
  }) async {
    return const PushNotificationPlatformStartResult(supported: true);
  }

  @override
  Future<String?> resolvePushToken(String? pushTokenOverride) async {
    return pushTokenOverride ?? 'test-push-token';
  }

  @override
  Future<String> installationId() async => 'test-installation';

  @override
  PushDevicePlatform devicePlatform() => PushDevicePlatform.ios;

  @override
  Future<void> dispose() async {}
}

const _config = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: true,
);
