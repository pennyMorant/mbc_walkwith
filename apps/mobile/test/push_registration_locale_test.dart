import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/localization/app_content_locale.dart';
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

/// The device registers in the App's content locale, the one requests are
/// sent in (`appContentLocaleProvider`), not one read from the platform.
void main() {
  test('registers in the App content locale and follows its change', () async {
    final (:container, :backend) = await _start();
    final locales = container.read(appContentLocaleProvider.notifier);

    locales.followDeviceLocales(const [Locale('es')]);
    await container
        .read(pushNotificationsControllerProvider.notifier)
        .syncCurrentSession();
    locales.followDeviceLocales(const [
      Locale.fromSubtags(languageCode: 'zh', scriptCode: 'Hant'),
    ]);
    await container
        .read(pushNotificationsControllerProvider.notifier)
        .syncCurrentSession();

    // The first registration is the start's, in the test device's language.
    expect(backend.locales.skip(1), ['es', 'zh-Hant']);
  });

  test('registers in an overridden App content locale', () async {
    final (:container, :backend) = await _start(locale: 'zh-Hans');

    expect(backend.locales, ['zh-Hans']);
    expect(container.read(appContentLocaleProvider), 'zh-Hans');
  });
}

Future<({ProviderContainer container, _Backend backend})> _start({
  String? locale,
}) async {
  SharedPreferences.setMockInitialValues({});
  final preferences = await SharedPreferences.getInstance();
  final backend = _Backend();
  final container = ProviderContainer.test(
    overrides: [
      appConfigProvider.overrideWithValue(_config),
      appErrorReporterProvider.overrideWithValue(
        LocalAppErrorReporter(logToConsole: false),
      ),
      if (locale != null)
        appContentLocaleProvider.overrideWithBuild((_, _) => locale),
      memberSessionOverride(null),
      sharedPreferencesProvider.overrideWithValue(preferences),
      systemNotificationPermissionServiceProvider.overrideWithValue(
        FakeNotificationPermissions(status: PushPermissionStatus.authorized),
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

  final List<String> locales = [];

  @override
  Future<void> upsertGuestDevice({
    required PushDeviceRegistrationPayload payload,
  }) async {
    locales.add(payload.locale);
  }
}

class _Platform implements PushNotificationPlatformService {
  @override
  bool get isReady => true;

  @override
  Future<PushNotificationPlatformStartResult> start({
    required PushNotificationRouteHandler onRoute,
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
