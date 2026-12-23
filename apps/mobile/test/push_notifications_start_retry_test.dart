import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/notifications/application/push_notifications_controller.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_platform_service.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_platform_types.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_repository.dart';
import 'package:mbc_walkwith/features/notifications/data/system_notification_permission_service.dart';
import 'package:mbc_walkwith/features/notifications/domain/push_device.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('a failed push start is reported, stays shown through a resume that '
      'fails again, and the next resume starts and registers', () async {
    final platform = _Platform(failingStarts: 2);
    final harness = await _Harness.create(platform: platform);
    final controller = harness.controller;

    await controller.start(_router());
    expect(harness.state.lastError, isA<PlatformException>());
    expect(harness.reportContexts, ['starting push notifications']);
    expect(harness.backend.guestUpserts, 0);

    // A resume starts again; this start fails too.
    await controller.refreshPermissionAndSync();
    expect(platform.starts, 2);
    expect(harness.state.lastError, isA<PlatformException>());
    expect(harness.state.isRegistered, isFalse);
    expect(harness.reportContexts, [
      'starting push notifications',
      'syncing push notifications',
    ]);

    await controller.refreshPermissionAndSync();
    expect(platform.starts, 3);
    expect(harness.backend.guestUpserts, 1);
    expect(harness.state.isRegistered, isTrue);
    expect(harness.state.lastError, isNull);

    // Started: later syncs do not start the platform again.
    await controller.syncCurrentSession();
    expect(platform.starts, 3);
    expect(harness.backend.guestUpserts, 2);
  });

  test('push without Firebase keeps its setup error through a resume and '
      'is not started again', () async {
    final platform = _Platform(setupError: 'Firebase is not configured.');
    final harness = await _Harness.create(platform: platform);

    await harness.controller.start(_router());
    await harness.controller.refreshPermissionAndSync();
    await harness.controller.requestPermissionAndSync();

    expect(harness.state.lastError, 'Firebase is not configured.');
    expect(harness.state.permissionGranted, isTrue);
    expect(platform.starts, 1);
    expect(harness.backend.guestUpserts, 0);
    expect(harness.reportContexts, isEmpty);
  });

  test('a registration nobody awaits reports its failure unless the backend '
      'answered', () async {
    final harness = await _Harness.create(platform: _Platform());
    await harness.controller.start(_router());
    expect(harness.backend.guestUpserts, 1);

    harness.backend.upsertError = const ApiError(
      message: 'Push token is invalid.',
      statusCode: 400,
      code: 'validation_failed',
    );
    await harness.controller.syncCurrentSession();
    expect(harness.state.lastError, isA<ApiError>());
    expect(harness.reportContexts, isEmpty);

    harness.backend.upsertError = StateError('registration bug');
    await harness.controller.syncCurrentSession();
    expect(harness.state.lastError, isA<StateError>());
    expect(harness.reportContexts, ['registering for push notifications']);
  });
}

class _Harness {
  _Harness(this.container, this.backend, this.reporter);

  static Future<_Harness> create({required _Platform platform}) async {
    SharedPreferences.setMockInitialValues({
      'push_notification_permission_requested_once': true,
    });
    final preferences = await SharedPreferences.getInstance();
    final backend = _Backend();
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final container = ProviderContainer.test(
      overrides: [
        appConfigProvider.overrideWithValue(_config),
        appErrorReporterProvider.overrideWithValue(reporter),
        memberSessionOverride(null),
        sharedPreferencesProvider.overrideWithValue(preferences),
        systemNotificationPermissionServiceProvider.overrideWithValue(
          _Permissions(),
        ),
        pushNotificationPlatformServiceProvider.overrideWithValue(platform),
        pushNotificationRepositoryProvider.overrideWithValue(backend),
      ],
    );
    return _Harness(container, backend, reporter);
  }

  final ProviderContainer container;
  final _Backend backend;
  final LocalAppErrorReporter reporter;

  PushNotificationsController get controller =>
      container.read(pushNotificationsControllerProvider.notifier);

  PushNotificationsState get state =>
      container.read(pushNotificationsControllerProvider);

  List<String?> get reportContexts =>
      reporter.recentReports.map((report) => report.context).toList();
}

GoRouter _router() => GoRouter(
  routes: [GoRoute(path: '/', builder: (_, _) => const SizedBox.shrink())],
);

/// Its first [failingStarts] starts throw, as when the notification
/// presenter or the initial message lookup fails after Firebase started.
class _Platform implements PushNotificationPlatformService {
  _Platform({this.failingStarts = 0, this.setupError});

  int failingStarts;
  final String? setupError;
  int starts = 0;
  bool _ready = false;

  @override
  bool get isReady => _ready;

  @override
  Future<PushNotificationPlatformStartResult> start({
    required PushNotificationRouteHandler onRoute,
    required PushNotificationTokenRefreshHandler onTokenRefresh,
  }) async {
    starts += 1;
    if (setupError case final error?) {
      return PushNotificationPlatformStartResult.unsupported(setupError: error);
    }
    if (failingStarts > 0) {
      failingStarts -= 1;
      // A new error per failure, as the plugin throws.
      throw PlatformException(code: 'presenter_unavailable');
    }
    _ready = true;
    return const PushNotificationPlatformStartResult(supported: true);
  }

  @override
  Future<String?> resolvePushToken(String? pushTokenOverride) async =>
      pushTokenOverride ?? 'synthetic-push-token';

  @override
  Future<String> installationId() async => 'synthetic-installation';

  @override
  PushDevicePlatform devicePlatform() => PushDevicePlatform.android;

  @override
  Future<void> dispose() async {}
}

class _Permissions implements SystemNotificationPermissionService {
  @override
  bool get isSupported => true;

  @override
  Future<PushPermissionStatus> currentStatus() async =>
      PushPermissionStatus.authorized;

  @override
  Future<PushPermissionStatus> requestStatus() async =>
      PushPermissionStatus.authorized;

  @override
  Future<void> openSettings() async {}
}

class _Backend extends PushNotificationRepository {
  _Backend() : super(apiClient: ApiClient(config: _config));

  int guestUpserts = 0;
  Object? upsertError;

  @override
  Future<void> upsertGuestDevice({
    required PushDeviceRegistrationPayload payload,
  }) async {
    if (upsertError case final error?) throw error;
    guestUpserts += 1;
  }

  @override
  Future<void> upsertCurrentDevice({
    required MemberSession session,
    required PushDeviceRegistrationPayload payload,
  }) async {}
}

const _config = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: true,
);
