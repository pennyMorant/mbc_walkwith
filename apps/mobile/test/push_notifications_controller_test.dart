import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/member_auth/application/member_sign_out_coordinator.dart';
import 'package:mbc_walkwith/features/notifications/application/notification_inbox_provider.dart';
import 'package:mbc_walkwith/features/notifications/application/push_notifications_controller.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_inbox_repository.dart';
import 'package:mbc_walkwith/features/notifications/domain/push_notification_inbox_item.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_platform_service.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_platform_types.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_repository.dart';
import 'package:mbc_walkwith/features/notifications/data/system_notification_permission_service.dart';
import 'package:mbc_walkwith/features/notifications/domain/push_device.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';

void main() {
  test('device registration follows member sign-in and sign-out', () async {
    SharedPreferences.setMockInitialValues({
      'push_notification_permission_requested_once': true,
    });
    final preferences = await SharedPreferences.getInstance();
    final pushRepository = _FakePushNotificationRepository();
    MemberSession? currentSession;
    final container = ProviderContainer(
      overrides: [
        appConfigProvider.overrideWithValue(_testAppConfig),
        memberSessionOverrideWith(() => currentSession),
        sharedPreferencesProvider.overrideWithValue(preferences),
        systemNotificationPermissionServiceProvider.overrideWithValue(
          _FakeSystemNotificationPermissionService(
            permissionStatus: PushPermissionStatus.authorized,
          ),
        ),
        pushNotificationPlatformServiceProvider.overrideWithValue(
          _FakePushNotificationPlatformService(),
        ),
        pushNotificationRepositoryProvider.overrideWithValue(pushRepository),
      ],
    );
    addTearDown(container.dispose);
    await container
        .read(pushNotificationsControllerProvider.notifier)
        .start(_testRouter());
    expect(pushRepository.guestRegistrations, 1);

    currentSession = _memberSession;
    container.invalidate(memberSessionProvider);
    await container.read(memberSessionProvider.future);
    await _settle();
    expect(pushRepository.memberRegistrations, ['member-token']);

    currentSession = null;
    container.invalidate(memberSessionProvider);
    await container.read(memberSessionProvider.future);
    await _settle();
    expect(pushRepository.guestRegistrations, 2);
  });

  TestWidgetsFlutterBinding.ensureInitialized();

  test(
    'each registration saves the account its pushes are kept under',
    () async {
      SharedPreferences.setMockInitialValues({
        'push_notification_permission_requested_once': true,
      });
      final preferences = await SharedPreferences.getInstance();
      MemberSession? currentSession;
      final container = _registrationContainer(
        preferences,
        session: () => currentSession,
      );
      final inbox = container.read(pushNotificationInboxRepositoryProvider);
      await container
          .read(pushNotificationsControllerProvider.notifier)
          .start(_testRouter());
      expect(inbox.registrationOwner, 'guest');

      currentSession = _memberSession;
      container.invalidate(memberSessionProvider);
      await container.read(memberSessionProvider.future);
      await _settle();
      expect(inbox.registrationOwner, 'member:member-1');

      currentSession = null;
      container.invalidate(memberSessionProvider);
      await container.read(memberSessionProvider.future);
      await _settle();
      expect(inbox.registrationOwner, 'guest');
    },
  );

  test('a failed move to another account leaves no owner for pushes', () async {
    SharedPreferences.setMockInitialValues({
      'push_notification_permission_requested_once': true,
    });
    final preferences = await SharedPreferences.getInstance();
    final pushRepository = _FakePushNotificationRepository()
      ..failMemberRegistration = true;
    MemberSession? currentSession;
    final container = _registrationContainer(
      preferences,
      session: () => currentSession,
      pushRepository: pushRepository,
    );
    final inbox = container.read(pushNotificationInboxRepositoryProvider);
    await container
        .read(pushNotificationsControllerProvider.notifier)
        .start(_testRouter());
    expect(inbox.registrationOwner, 'guest');

    currentSession = _memberSession;
    container.invalidate(memberSessionProvider);
    await container.read(memberSessionProvider.future);
    await _settle();

    // The backend may hold either registration, so no push is kept as the
    // guest's until one is confirmed.
    expect(inbox.registrationOwner, isNull);
  });

  test('pushes around member sign-out never reach the guest inbox', () async {
    SharedPreferences.setMockInitialValues({
      'push_notification_permission_requested_once': true,
    });
    final preferences = await SharedPreferences.getInstance();
    final pushRepository = _FakePushNotificationRepository();
    final container = ProviderContainer.test(
      overrides: [
        ..._registrationOverrides(preferences, pushRepository),
        memberSessionProvider.overrideWith(_SignOutSessionNotifier.new),
      ],
    );
    final inbox = container.read(pushNotificationInboxRepositoryProvider);
    await container
        .read(pushNotificationsControllerProvider.notifier)
        .start(_testRouter());
    container.read(notificationInboxProvider);
    expect(inbox.registrationOwner, 'member:member-1');
    await inbox.recordRemoteMessage(_push('while-signed-in'));

    // Pushes still reach the device after the revoke and before the guest
    // registration lands; neither is kept for anyone.
    final keptInBetween = <PushNotificationInboxItem?>[];
    pushRepository.onRevoke = () async => keptInBetween.add(
      await inbox.recordRemoteMessage(_push('after-revoke')),
    );
    pushRepository.onGuestRegistration = () async => keptInBetween.add(
      await inbox.recordRemoteMessage(_push('before-guest-registration')),
    );
    await container.read(memberSignOutCoordinatorProvider).signOut();
    await _settle();

    expect(keptInBetween, [isNull, isNull]);
    expect(pushRepository.revokedTokens, ['member-token']);
    expect(inbox.registrationOwner, 'guest');
    final guestInbox = container.read(notificationInboxProvider);
    expect(guestInbox.isRemote, isFalse);
    expect(guestInbox.items, isEmpty);
    expect(inbox.listItems(accountKey: 'guest'), isEmpty);
    expect(inbox.listItems(accountKey: 'member:member-1'), isEmpty);
  });

  test('a failed push revoke is reported and sign-out completes', () async {
    SharedPreferences.setMockInitialValues({
      'push_notification_permission_requested_once': true,
    });
    final preferences = await SharedPreferences.getInstance();
    final pushRepository = _FakePushNotificationRepository()
      ..onRevoke = () async => throw StateError('revoke failed');
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final container = ProviderContainer.test(
      overrides: [
        ..._registrationOverrides(preferences, pushRepository),
        appErrorReporterProvider.overrideWithValue(reporter),
        memberSessionProvider.overrideWith(_SignOutSessionNotifier.new),
      ],
    );
    await container
        .read(pushNotificationsControllerProvider.notifier)
        .start(_testRouter());

    await container.read(memberSignOutCoordinatorProvider).signOut();
    await _settle();

    expect(container.read(memberSessionProvider).value, isNull);
    expect(reporter.recentReports.map((report) => report.context), [
      'revoking the push registration',
    ]);
  });

  test(
    'first start requests permission once and registers guest token',
    () async {
      SharedPreferences.setMockInitialValues({});
      final preferences = await SharedPreferences.getInstance();
      final permission = _FakeSystemNotificationPermissionService();
      final platform = _FakePushNotificationPlatformService();
      final pushRepository = _FakePushNotificationRepository();
      final container = ProviderContainer(
        overrides: [
          appConfigProvider.overrideWithValue(_testAppConfig),
          memberSessionOverride(null),
          sharedPreferencesProvider.overrideWithValue(preferences),
          systemNotificationPermissionServiceProvider.overrideWithValue(
            permission,
          ),
          pushNotificationPlatformServiceProvider.overrideWithValue(platform),
          pushNotificationRepositoryProvider.overrideWithValue(pushRepository),
        ],
      );
      addTearDown(container.dispose);

      await container
          .read(pushNotificationsControllerProvider.notifier)
          .start(_testRouter());

      final state = container.read(pushNotificationsControllerProvider);
      expect(permission.requestPermissionCount, 1);
      expect(state.permissionGranted, isTrue);
      expect(pushRepository.guestRegistrations, 1);
      expect(
        pushRepository.lastPermissionStatus,
        PushPermissionStatus.authorized,
      );
    },
  );

  test('granted switch path opens native notification settings', () async {
    SharedPreferences.setMockInitialValues({
      'push_notification_permission_requested_once': true,
    });
    final preferences = await SharedPreferences.getInstance();
    final permission = _FakeSystemNotificationPermissionService(
      permissionStatus: PushPermissionStatus.authorized,
    );
    final platform = _FakePushNotificationPlatformService();
    final container = ProviderContainer(
      overrides: [
        appConfigProvider.overrideWithValue(_testAppConfig),
        memberSessionOverride(null),
        sharedPreferencesProvider.overrideWithValue(preferences),
        systemNotificationPermissionServiceProvider.overrideWithValue(
          permission,
        ),
        pushNotificationPlatformServiceProvider.overrideWithValue(platform),
        pushNotificationRepositoryProvider.overrideWithValue(
          _FakePushNotificationRepository(),
        ),
      ],
    );
    addTearDown(container.dispose);
    final controller = container.read(
      pushNotificationsControllerProvider.notifier,
    );

    await controller.start(_testRouter());
    await controller.openSystemNotificationSettingsAndRefresh();

    expect(permission.openSettingsCount, 1);
    expect(
      container.read(pushNotificationsControllerProvider).permissionGranted,
      isTrue,
    );
  });

  test(
    'system permission remains available when Firebase push is unavailable',
    () async {
      SharedPreferences.setMockInitialValues({});
      final preferences = await SharedPreferences.getInstance();
      final permission = _FakeSystemNotificationPermissionService();
      final platform = _FakePushNotificationPlatformService(
        supported: false,
        setupError: 'Firebase is not configured.',
      );
      final pushRepository = _FakePushNotificationRepository();
      final container = ProviderContainer(
        overrides: [
          appConfigProvider.overrideWithValue(_testAppConfig),
          memberSessionOverride(null),
          sharedPreferencesProvider.overrideWithValue(preferences),
          systemNotificationPermissionServiceProvider.overrideWithValue(
            permission,
          ),
          pushNotificationPlatformServiceProvider.overrideWithValue(platform),
          pushNotificationRepositoryProvider.overrideWithValue(pushRepository),
        ],
      );
      addTearDown(container.dispose);

      await container
          .read(pushNotificationsControllerProvider.notifier)
          .start(_testRouter());

      final state = container.read(pushNotificationsControllerProvider);
      expect(permission.requestPermissionCount, 1);
      expect(state.supported, isTrue);
      expect(state.permissionGranted, isTrue);
      expect(state.isRegistered, isFalse);
      expect(state.lastError, 'Firebase is not configured.');
      expect(pushRepository.guestRegistrations, 0);
    },
  );

  test(
    'failed initial permission request does not consume the first request',
    () async {
      SharedPreferences.setMockInitialValues({});
      final preferences = await SharedPreferences.getInstance();
      final permission = _FakeSystemNotificationPermissionService(
        failRequest: true,
      );
      final container = ProviderContainer(
        overrides: [
          appConfigProvider.overrideWithValue(_testAppConfig),
          memberSessionOverride(null),
          sharedPreferencesProvider.overrideWithValue(preferences),
          systemNotificationPermissionServiceProvider.overrideWithValue(
            permission,
          ),
          pushNotificationPlatformServiceProvider.overrideWithValue(
            _FakePushNotificationPlatformService(),
          ),
          pushNotificationRepositoryProvider.overrideWithValue(
            _FakePushNotificationRepository(),
          ),
        ],
      );
      addTearDown(container.dispose);

      await container
          .read(pushNotificationsControllerProvider.notifier)
          .start(_testRouter());

      expect(permission.requestPermissionCount, 1);
      expect(
        preferences.getBool('push_notification_permission_requested_once'),
        isNot(true),
      );
    },
  );
}

GoRouter _testRouter() {
  return GoRouter(
    routes: [
      GoRoute(path: '/', builder: (context, state) => const SizedBox.shrink()),
    ],
  );
}

class _FakePushNotificationPlatformService
    implements PushNotificationPlatformService {
  _FakePushNotificationPlatformService({
    this.supported = true,
    this.setupError,
  });

  final bool supported;
  final String? setupError;

  @override
  bool get isReady => supported;

  @override
  Future<PushNotificationPlatformStartResult> start({
    required PushNotificationRouteHandler onRoute,
    required PushNotificationTokenRefreshHandler onTokenRefresh,
  }) async {
    return PushNotificationPlatformStartResult(
      supported: supported,
      setupError: setupError,
    );
  }

  @override
  Future<String?> resolvePushToken(String? pushTokenOverride) async {
    return pushTokenOverride ?? 'test-push-token';
  }

  @override
  Future<String> installationId() async => 'test-installation';

  @override
  PushDevicePlatform devicePlatform() => PushDevicePlatform.android;

  @override
  Future<void> dispose() async {}
}

class _FakeSystemNotificationPermissionService
    implements SystemNotificationPermissionService {
  _FakeSystemNotificationPermissionService({
    this.permissionStatus = PushPermissionStatus.notDetermined,
    this.failRequest = false,
  });

  PushPermissionStatus permissionStatus;
  final bool failRequest;
  @override
  bool get isSupported => true;
  int requestPermissionCount = 0;
  int openSettingsCount = 0;

  @override
  Future<PushPermissionStatus> currentStatus() async => permissionStatus;

  @override
  Future<PushPermissionStatus> requestStatus() async {
    requestPermissionCount += 1;
    if (failRequest) {
      throw StateError('permission service unavailable');
    }
    permissionStatus = PushPermissionStatus.authorized;
    return permissionStatus;
  }

  @override
  Future<void> openSettings() async {
    openSettingsCount += 1;
  }
}

class _FakePushNotificationRepository extends PushNotificationRepository {
  _FakePushNotificationRepository()
    : super(apiClient: ApiClient(config: _testAppConfig));

  int guestRegistrations = 0;
  final List<String> memberRegistrations = [];
  final List<String> revokedTokens = [];
  PushPermissionStatus? lastPermissionStatus;
  bool failMemberRegistration = false;
  Future<void> Function()? onRevoke;
  Future<void> Function()? onGuestRegistration;

  @override
  Future<void> upsertGuestDevice({
    required PushDeviceRegistrationPayload payload,
  }) async {
    await onGuestRegistration?.call();
    guestRegistrations += 1;
    lastPermissionStatus = payload.permissionStatus;
  }

  @override
  Future<void> upsertCurrentDevice({
    required MemberSession session,
    required PushDeviceRegistrationPayload payload,
  }) async {
    if (failMemberRegistration) {
      throw StateError('member registration failed');
    }
    memberRegistrations.add(session.accessToken);
    lastPermissionStatus = payload.permissionStatus;
  }

  @override
  Future<void> revokeCurrentDevice({
    required MemberSession session,
    required String installationId,
  }) async {
    await onRevoke?.call();
    revokedTokens.add(session.accessToken);
  }

  @override
  Future<MemberNotificationInboxResult> listInbox({
    required MemberSession session,
    int limit = 50,
  }) async {
    return const MemberNotificationInboxResult(items: [], unreadCount: 0);
  }
}

class _SignOutSessionNotifier extends MemberSessionNotifier {
  @override
  FutureOr<MemberSession?> build() => _memberSession;

  @override
  Future<void> signOut() async {
    state = const AsyncData(null);
  }
}

ProviderContainer _registrationContainer(
  SharedPreferences preferences, {
  required MemberSession? Function() session,
  _FakePushNotificationRepository? pushRepository,
}) {
  return ProviderContainer.test(
    overrides: [
      ..._registrationOverrides(
        preferences,
        pushRepository ?? _FakePushNotificationRepository(),
      ),
      memberSessionOverrideWith(session),
    ],
  );
}

List<Override> _registrationOverrides(
  SharedPreferences preferences,
  _FakePushNotificationRepository pushRepository,
) {
  return [
    appConfigProvider.overrideWithValue(_testAppConfig),
    sharedPreferencesProvider.overrideWithValue(preferences),
    systemNotificationPermissionServiceProvider.overrideWithValue(
      _FakeSystemNotificationPermissionService(
        permissionStatus: PushPermissionStatus.authorized,
      ),
    ),
    pushNotificationPlatformServiceProvider.overrideWithValue(
      _FakePushNotificationPlatformService(),
    ),
    pushNotificationRepositoryProvider.overrideWithValue(pushRepository),
  ];
}

/// A push the backend sent to member-1's registration.
RemoteMessage _push(String id) {
  return RemoteMessage(
    messageId: id,
    notification: const RemoteNotification(
      title: 'Members update',
      body: 'A synthetic members-only update.',
    ),
    data: const {
      'type': 'life_post_published',
      'lifePostId': 'post-1',
      'recipientAccount': 'member:member-1',
    },
  );
}

const _testAppConfig = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: true,
);

Future<void> _settle() async {
  for (var i = 0; i < 5; i += 1) {
    await Future<void>.delayed(Duration.zero);
  }
}

const _memberSession = MemberSession(
  accessToken: 'member-token',
  member: MemberProfile(
    id: 'member-1',
    email: 'member@example.com',
    displayName: 'Member',
    roles: ['member'],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);
