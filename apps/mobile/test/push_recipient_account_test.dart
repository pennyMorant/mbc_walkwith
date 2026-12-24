import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/member_auth/application/member_sign_out_coordinator.dart';
import 'package:mbc_walkwith/features/notifications/application/notification_permission_controller.dart';
import 'package:mbc_walkwith/features/notifications/application/push_notifications_controller.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_inbox_repository.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_platform_service.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_platform_types.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_repository.dart';
import 'package:mbc_walkwith/features/notifications/data/system_notification_permission_service.dart';
import 'package:mbc_walkwith/features/notifications/domain/push_device.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';

/// A push is kept only for the account the backend sent it to, so a member's
/// push opened from the system tray after the session moved on stays out of
/// the next account's inbox.
void main() {
  late ProviderContainer container;
  late PushNotificationInboxRepository inbox;
  late _Permission permission;
  late _FakePushRepository backend;

  setUp(() async {
    SharedPreferences.setMockInitialValues({
      'push_notification_permission_requested_once': true,
    });
    final preferences = await SharedPreferences.getInstance();
    permission = _Permission();
    backend = _FakePushRepository();
    container = ProviderContainer.test(
      overrides: [
        appConfigProvider.overrideWithValue(_testAppConfig),
        sharedPreferencesProvider.overrideWithValue(preferences),
        systemNotificationPermissionServiceProvider.overrideWithValue(
          permission,
        ),
        pushNotificationPlatformServiceProvider.overrideWithValue(
          _FakePlatformService(),
        ),
        pushNotificationRepositoryProvider.overrideWithValue(backend),
        memberSessionProvider.overrideWith(
          () => _SessionNotifier(Future.value(_firstMember)),
        ),
      ],
    );
    inbox = container.read(pushNotificationInboxRepositoryProvider);
    await container.read(pushNotificationsControllerProvider.notifier).start();
    expect(inbox.registrationOwner, 'member:member-1');
  });

  Future<void> signOut() async {
    await container.read(memberSignOutCoordinatorProvider).signOut();
    await _settle();
  }

  test('a member push opened from the tray after sign-out stays out of the '
      'guest inbox', () async {
    await signOut();
    expect(inbox.registrationOwner, 'guest');

    // The guest taps the member's notification left in the tray.
    await inbox.recordRemoteMessage(
      _push('members-only-push', to: 'member:member-1'),
      markRead: true,
    );

    expect(inbox.listItems(accountKey: 'guest'), isEmpty);
    expect(inbox.listItems(accountKey: 'member:member-1'), isEmpty);
  });

  test('a member push opened after an account switch stays out of the next '
      "member's inbox", () async {
    await signOut();
    _sessionNotifier(container).adopt(_secondMember);
    await _settle();
    expect(inbox.registrationOwner, 'member:member-2');

    await inbox.recordRemoteMessage(
      _push('first-member-push', to: 'member:member-1'),
      markRead: true,
    );
    await inbox.recordRemoteMessage(
      _push('second-member-push', to: 'member:member-2'),
      markRead: true,
    );

    expect(inbox.listItems(accountKey: 'member:member-1'), isEmpty);
    expect(
      inbox.listItems(accountKey: 'member:member-2').map((item) => item.id),
      ['second-member-push'],
    );
  });

  for (final status in [
    PushPermissionStatus.authorized,
    PushPermissionStatus.denied,
  ]) {
    test('a push that arrives after the session expires is not kept for the '
        'expired member (${status.name})', () async {
      // With notifications turned off the device does not register again,
      // and the backend still sends the member's pushes to it.
      permission.status = status;
      // The return to the App reads the permission again.
      await container.read(notificationPermissionProvider.notifier).refresh();
      await _settle();
      _sessionNotifier(container).adopt(null);

      await inbox.recordRemoteMessage(
        _push('just-after-expiry', to: 'member:member-1'),
      );
      await _settle();
      await inbox.recordRemoteMessage(_push('later', to: 'member:member-1'));

      expect(inbox.listItems(accountKey: 'member:member-1'), isEmpty);
      expect(inbox.listItems(accountKey: 'guest'), isEmpty);
      if (status.allowsNotifications) {
        expect(backend.guestUpserts, 1);
        expect(inbox.registrationOwner, 'guest');
      } else {
        // No guest registration, so no account owns the pushes that arrive.
        expect(backend.guestUpserts, 0);
        expect(inbox.registrationOwner, isNull);
      }
    });
  }
}

_SessionNotifier _sessionNotifier(ProviderContainer container) =>
    container.read(memberSessionProvider.notifier) as _SessionNotifier;

RemoteMessage _push(String id, {required String to}) {
  return RemoteMessage(
    messageId: id,
    sentTime: DateTime.utc(2026, 7, 14, 12),
    notification: const RemoteNotification(
      title: 'Members update',
      body: 'A synthetic members-only update.',
    ),
    data: {'type': 'prayer_update_published', 'recipientAccount': to},
  );
}

Future<void> _settle() async {
  for (var i = 0; i < 20; i += 1) {
    await Future<void>.delayed(Duration.zero);
  }
}

class _SessionNotifier extends ControlledMemberSessionNotifier {
  _SessionNotifier(super.restore);

  @override
  Future<void> signOut() async => adopt(null);
}

class _FakePushRepository extends PushNotificationRepository {
  _FakePushRepository() : super(apiClient: ApiClient(config: _testAppConfig));

  @override
  Future<void> upsertCurrentDevice({
    required MemberSession session,
    required PushDeviceRegistrationPayload payload,
  }) async {}

  int guestUpserts = 0;

  @override
  Future<void> upsertGuestDevice({
    required PushDeviceRegistrationPayload payload,
  }) async {
    guestUpserts += 1;
  }

  @override
  Future<void> revokeCurrentDevice({
    required MemberSession session,
    required String installationId,
  }) async {}
}

class _FakePlatformService implements PushNotificationPlatformService {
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
  PushDevicePlatform devicePlatform() => PushDevicePlatform.android;

  @override
  Future<void> dispose() async {}
}

class _Permission implements SystemNotificationPermissionService {
  PushPermissionStatus status = PushPermissionStatus.authorized;

  @override
  bool get isSupported => true;

  @override
  Future<PushPermissionStatus> currentStatus() async => status;

  @override
  Future<PushPermissionStatus> requestStatus() async =>
      PushPermissionStatus.authorized;

  @override
  Future<void> openSettings() async {}
}

const _testAppConfig = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: true,
);

const _firstMember = MemberSession(
  accessToken: 'member-token-1',
  member: MemberProfile(
    id: 'member-1',
    email: 'member1@example.com',
    displayName: 'First Member',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);

const _secondMember = MemberSession(
  accessToken: 'member-token-2',
  member: MemberProfile(
    id: 'member-2',
    email: 'member2@example.com',
    displayName: 'Second Member',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);
