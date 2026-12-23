import 'dart:async';
import 'dart:convert';

import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/member_auth/application/member_sign_out_coordinator.dart';
import 'package:mbc_walkwith/features/notifications/application/push_notifications_controller.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_inbox_repository.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_platform_service.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_platform_types.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_repository.dart';
import 'package:mbc_walkwith/features/notifications/data/system_notification_permission_service.dart';
import 'package:mbc_walkwith/features/notifications/domain/push_device.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';

/// Device registration calls run one at a time, in order, so the backend
/// always ends up registered for the latest session.
void main() {
  late _GatedPushRepository backend;

  setUp(() {
    backend = _GatedPushRepository();
  });

  Future<ProviderContainer> containerFor(
    MemberSessionNotifier Function() session, {
    Map<String, Object> preferences = const {},
    _FakePlatformService? platform,
  }) async {
    SharedPreferences.setMockInitialValues({
      'push_notification_permission_requested_once': true,
      ...preferences,
    });
    final prefs = await SharedPreferences.getInstance();
    final container = ProviderContainer.test(
      overrides: [
        appConfigProvider.overrideWithValue(_testAppConfig),
        sharedPreferencesProvider.overrideWithValue(prefs),
        systemNotificationPermissionServiceProvider.overrideWithValue(
          _GrantedPermission(),
        ),
        pushNotificationPlatformServiceProvider.overrideWithValue(
          platform ?? _FakePlatformService(),
        ),
        pushNotificationRepositoryProvider.overrideWithValue(backend),
        memberSessionProvider.overrideWith(session),
      ],
    );
    return container;
  }

  PushNotificationsController controller(ProviderContainer container) =>
      container.read(pushNotificationsControllerProvider.notifier);

  String? owner(ProviderContainer container) =>
      container.read(pushNotificationInboxRepositoryProvider).registrationOwner;

  test('a member upsert released after the session ended leaves the guest '
      'registration', () async {
    final container = await containerFor(
      () => _SessionNotifier(Future.value(_member)),
    );
    final memberUpsert = backend.holdMemberUpsert();
    unawaited(controller(container).start(_router()));
    await _settle();
    expect(backend.calls, ['member:start']);

    // The backend ends the session while the member upsert is still out.
    (container.read(memberSessionProvider.notifier) as _SessionNotifier).adopt(
      null,
    );
    await _settle();
    expect(backend.calls, ['member:start'], reason: 'the guest upsert waits');

    memberUpsert.complete();
    await _settle();

    expect(backend.calls, ['member:start', 'member:done', 'guest']);
    expect(backend.registeredAs, 'guest');
    expect(owner(container), 'guest');
  });

  test(
    'sign-out revokes and registers the guest after a slow member upsert',
    () async {
      final container = await containerFor(
        () => _SessionNotifier(Future.value(_member)),
      );
      final memberUpsert = backend.holdMemberUpsert();
      unawaited(controller(container).start(_router()));
      await _settle();

      final signingOut = container
          .read(memberSignOutCoordinatorProvider)
          .signOut();
      await _settle();
      expect(backend.calls, ['member:start'], reason: 'the revoke waits');

      memberUpsert.complete();
      await signingOut;
      await _settle();

      expect(backend.calls, [
        'member:start',
        'member:done',
        'revoke:member-token',
        'guest',
      ]);
      expect(backend.registeredAs, 'guest');
      expect(owner(container), 'guest');
    },
  );

  for (final (trigger, registerAgain)
      in <
        (String, Future<void> Function(ProviderContainer, _FakePlatformService))
      >[
        (
          'an FCM token refresh',
          (container, platform) => platform.onTokenRefresh!('rotated-token'),
        ),
        (
          'a resume',
          (container, platform) =>
              controller(container).refreshPermissionAndSync(),
        ),
        (
          'a locale change',
          (container, platform) => controller(container).syncCurrentSession(),
        ),
      ]) {
    test('$trigger while the logout is out does not register the signed-out '
        'member again', () async {
      final platform = _FakePlatformService();
      final container = await containerFor(
        () => _HeldLogoutSessionNotifier(Future.value(_member)),
        platform: platform,
      );
      final session = container.read(
        memberSessionProvider.notifier,
      ) as _HeldLogoutSessionNotifier;
      await controller(container).start(_router());

      final signingOut = container
          .read(memberSignOutCoordinatorProvider)
          .signOut();
      await _settle();
      expect(backend.calls, [
        'member:start',
        'member:done',
        'revoke:member-token',
      ]);

      unawaited(registerAgain(container, platform));
      await _settle();
      expect(
        backend.calls.last,
        'revoke:member-token',
        reason: 'the member stays revoked until the session ends',
      );
      expect(owner(container), isNull);

      // Even if the guest upsert then fails, for example offline, the backend
      // keeps no registration for the signed-out member.
      backend.failGuestUpsert = true;
      session.logout.complete();
      await signingOut;
      await _settle();

      expect(backend.calls, [
        'member:start',
        'member:done',
        'revoke:member-token',
        'guest:failed',
      ]);
      expect(backend.registeredAs, isNull);
    });
  }

  test(
    'a failed logout registers the member, still signed in, again',
    () async {
      final container = await containerFor(
        () => _HeldLogoutSessionNotifier(Future.value(_member)),
      );
      final session = container.read(
        memberSessionProvider.notifier,
      ) as _HeldLogoutSessionNotifier;
      await controller(container).start(_router());

      final signingOut = container
          .read(memberSignOutCoordinatorProvider)
          .signOut();
      await _settle();
      session.logout.completeError(StateError('secure storage failed'));
      await expectLater(signingOut, throwsStateError);
      await _settle();

      expect(container.read(memberSessionProvider).value, _member);
      expect(backend.calls, [
        'member:start',
        'member:done',
        'revoke:member-token',
        'member:start',
        'member:done',
      ]);
      expect(backend.registeredAs, 'member:member-token');
      expect(owner(container), 'member:member-1');
    },
  );

  test('a failed registration does not block the next one', () async {
    final container = await containerFor(
      () => _SessionNotifier(Future.value(_member)),
    );
    backend.failMemberUpsert = true;
    await controller(container).start(_router());
    expect(backend.registeredAs, isNull);
    expect(owner(container), isNull);

    (container.read(memberSessionProvider.notifier) as _SessionNotifier).adopt(
      null,
    );
    await _settle();

    expect(backend.registeredAs, 'guest');
    expect(owner(container), 'guest');
  });

  test('a failed session restore skips registration instead of registering '
      'a guest', () async {
    final container = await containerFor(
      () => _SessionNotifier(Future.error(StateError('restore failed'))),
      preferences: {'push_notification_registration_owner': 'member:member-1'},
    );

    await controller(container).start(_router());

    expect(backend.calls, isEmpty);
    expect(owner(container), 'member:member-1');
    final state = container.read(pushNotificationsControllerProvider);
    expect(state.isRegistered, isFalse);
    expect(state.lastError, isNotNull);
  });

  for (final (restoredAs, registeredAs, savedOwner) in [
    (null, 'guest', 'guest'),
    (_member, 'member:member-token', 'member:member-1'),
  ]) {
    test('a retried restore that settles as ${savedOwner.split(':').first} '
        'registers the device', () async {
      var restoreFails = true;
      final container = await containerFor(
        () => _RestoringSessionNotifier(() {
          if (restoreFails) throw StateError('restore failed');
          return restoredAs;
        }),
        preferences: {
          'push_notification_registration_owner': 'member:member-1',
          'push_notification_inbox_items_v2': [
            _storedPush('earlier-push', accountKey: 'member:member-1'),
          ],
        },
      );
      await controller(container).start(_router());
      expect(backend.calls, isEmpty);

      // The Mine tab retry, or the App resuming, restores again.
      restoreFails = false;
      container.invalidate(memberSessionProvider);
      await container.read(memberSessionProvider.future);
      await _settle();

      expect(backend.registeredAs, registeredAs);
      expect(owner(container), savedOwner);
      final inbox = container.read(pushNotificationInboxRepositoryProvider);
      expect(
        inbox.listItems(accountKey: 'member:member-1'),
        restoredAs == null ? isEmpty : hasLength(1),
      );
    });
  }

  test('a registration that fails after an FCM token refresh lands in '
      'lastError', () async {
    final platform = _FakePlatformService();
    final container = await containerFor(
      () => _SessionNotifier(Future.value(_member)),
      platform: platform,
    );
    await controller(container).start(_router());
    expect(backend.registeredAs, 'member:member-token');
    expect(container.read(pushNotificationsControllerProvider).lastError, null);

    backend.failMemberUpsert = true;
    // The Firebase service calls the handler without awaiting it.
    unawaited(platform.onTokenRefresh!('refreshed-push-token'));
    await _settle();

    expect(
      container.read(pushNotificationsControllerProvider).lastError,
      isA<StateError>(),
    );
  });
}

Future<void> _settle() async {
  for (var i = 0; i < 20; i += 1) {
    await Future<void>.delayed(Duration.zero);
  }
}

GoRouter _router() {
  return GoRouter(
    routes: [
      GoRoute(path: '/', builder: (context, state) => const SizedBox.shrink()),
    ],
  );
}

/// Restores asynchronously, as secure storage does, from [_restore] on every
/// build.
class _RestoringSessionNotifier extends MemberSessionNotifier {
  _RestoringSessionNotifier(this._restore);

  final MemberSession? Function() _restore;

  @override
  Future<MemberSession?> build() async => _restore();
}

String _storedPush(String id, {required String accountKey}) {
  return jsonEncode({
    'id': id,
    'type': 'life_post_published',
    'title': 'Members update',
    'body': 'A synthetic members-only update.',
    'receivedAt': '2026-07-14T12:00:00.000Z',
    'data': <String, String>{},
    'accountKey': accountKey,
  });
}

class _SessionNotifier extends ControlledMemberSessionNotifier {
  _SessionNotifier(super.restore);

  @override
  Future<void> signOut() async => adopt(null);
}

/// Holds the backend logout until the test completes [logout]; an error
/// fails the sign-out and keeps the session, as a failed secure storage
/// write does.
class _HeldLogoutSessionNotifier extends ControlledMemberSessionNotifier {
  _HeldLogoutSessionNotifier(super.restore);

  final logout = Completer<void>();

  @override
  Future<void> signOut() async {
    await logout.future;
    adopt(null);
  }
}

/// Records what the backend holds for this device. A member upsert can be
/// held until the test releases it.
class _GatedPushRepository extends PushNotificationRepository {
  _GatedPushRepository() : super(apiClient: ApiClient(config: _testAppConfig));

  final calls = <String>[];
  String? registeredAs;
  bool failMemberUpsert = false;
  bool failGuestUpsert = false;
  Completer<void>? _memberGate;

  Completer<void> holdMemberUpsert() => _memberGate = Completer<void>();

  @override
  Future<void> upsertCurrentDevice({
    required MemberSession session,
    required PushDeviceRegistrationPayload payload,
  }) async {
    if (failMemberUpsert) {
      throw StateError('member upsert failed');
    }
    calls.add('member:start');
    await _memberGate?.future;
    registeredAs = 'member:${session.accessToken}';
    calls.add('member:done');
  }

  @override
  Future<void> upsertGuestDevice({
    required PushDeviceRegistrationPayload payload,
  }) async {
    if (failGuestUpsert) {
      calls.add('guest:failed');
      throw StateError('guest upsert failed');
    }
    registeredAs = 'guest';
    calls.add('guest');
  }

  @override
  Future<void> revokeCurrentDevice({
    required MemberSession session,
    required String installationId,
  }) async {
    registeredAs = null;
    calls.add('revoke:${session.accessToken}');
  }
}

class _FakePlatformService implements PushNotificationPlatformService {
  /// The handler the controller gave for FCM token refreshes.
  PushNotificationTokenRefreshHandler? onTokenRefresh;

  @override
  bool get isReady => true;

  @override
  Future<PushNotificationPlatformStartResult> start({
    required PushNotificationRouteHandler onRoute,
    required PushNotificationTokenRefreshHandler onTokenRefresh,
  }) async {
    this.onTokenRefresh = onTokenRefresh;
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

class _GrantedPermission implements SystemNotificationPermissionService {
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

const _testAppConfig = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: true,
);

const _member = MemberSession(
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
