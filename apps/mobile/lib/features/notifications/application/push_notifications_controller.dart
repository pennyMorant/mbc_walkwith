import 'dart:async';
import 'dart:ui';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_session_repository.dart';
import '../../../core/storage/shared_preferences_provider.dart';
import '../data/push_notification_inbox_repository.dart';
import '../data/push_notification_platform_service.dart';
import '../data/push_notification_repository.dart';
import '../data/system_notification_permission_service.dart';
import 'push_notifications_state.dart';

export 'push_notifications_state.dart';

final pushNotificationsControllerProvider =
    NotifierProvider<PushNotificationsController, PushNotificationsState>(
      PushNotificationsController.new,
    );

class PushNotificationsController extends Notifier<PushNotificationsState> {
  static const _firstPermissionRequestKey =
      'push_notification_permission_requested_once';

  bool _started = false;
  bool _pushReady = false;
  PushNotificationPlatformService? _platformServiceInstance;

  PushNotificationRepository get _pushNotificationRepository =>
      ref.read(pushNotificationRepositoryProvider);

  PushNotificationInboxRepository get _inboxRepository =>
      ref.read(pushNotificationInboxRepositoryProvider);

  PushNotificationPlatformService get _platformService {
    final existing = _platformServiceInstance;
    if (existing != null) {
      return existing;
    }
    final created = ref.read(pushNotificationPlatformServiceProvider);
    _platformServiceInstance = created;
    return created;
  }

  SystemNotificationPermissionService get _permissionService =>
      ref.read(systemNotificationPermissionServiceProvider);

  @override
  PushNotificationsState build() {
    // Sign-in, account switch, sign-out, and server-side expiry all change the
    // session here, so the device registration follows the session owner
    // instead of each auth screen re-syncing it.
    ref.listen<AsyncValue<MemberSession?>>(memberSessionProvider, (
      previous,
      next,
    ) {
      if (next.isLoading ||
          previous?.value?.accessToken == next.value?.accessToken) {
        return;
      }
      if (!next.hasError) {
        // Sign-in, sign-out and expiry: the device keeps no other member's
        // pushes, whether or not a screen shows the inbox and whether or not
        // this device is registered for pushes.
        unawaited(
          _inboxRepository.dropOtherMembersPushes(
            localAccountKeyFor(next.value?.member.id),
          ),
        );
      }
      unawaited(_syncAfterSessionChange());
    });
    ref.onDispose(() {
      final platformService = _platformServiceInstance;
      if (platformService != null) {
        unawaited(platformService.dispose());
      }
    });
    return PushNotificationsState.initial;
  }

  Future<void> start(GoRouter router) async {
    if (_started) {
      return;
    }
    _started = true;

    final permissionService = _permissionService;
    state = state.copyWith(supported: permissionService.isSupported);
    if (permissionService.isSupported) {
      try {
        final permissionStatus = await permissionService.currentStatus();
        state = state.copyWith(permissionStatus: permissionStatus);
        await _requestInitialPermissionIfNeeded();
      } catch (error) {
        state = state.copyWith(lastError: error);
      }
    }

    try {
      final startResult = await _platformService.start(
        onRoute: router.go,
        onTokenRefresh: (token) =>
            _syncCurrentSession(pushTokenOverride: token),
      );
      _pushReady = startResult.supported && _platformService.isReady;
      if (!startResult.supported) {
        state = state.copyWith(
          lastError: startResult.setupError,
          isRegistered: false,
        );
        return;
      }
      await _syncCurrentSession();
    } catch (error) {
      state = state.copyWith(lastError: error, isRegistered: false);
    }
  }

  Future<void> requestPermissionAndSync() async {
    if (!_permissionService.isSupported) {
      return;
    }
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      await ref
          .read(sharedPreferencesProvider)
          .setBool(_firstPermissionRequestKey, true);
      final permissionStatus = await _permissionService.requestStatus();
      state = state.copyWith(permissionStatus: permissionStatus);
      await _syncCurrentSession();
    } catch (error) {
      state = state.copyWith(lastError: error);
    } finally {
      state = state.copyWith(isLoading: false);
    }
  }

  Future<void> openSystemNotificationSettingsAndRefresh() async {
    if (!_permissionService.isSupported) {
      return;
    }
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      await _permissionService.openSettings();
      await refreshPermissionAndSync();
    } catch (error) {
      state = state.copyWith(lastError: error);
    } finally {
      state = state.copyWith(isLoading: false);
    }
  }

  Future<void> refreshPermissionAndSync() async {
    if (!_permissionService.isSupported) {
      return;
    }
    try {
      final permissionStatus = await _permissionService.currentStatus();
      state = state.copyWith(
        permissionStatus: permissionStatus,
        clearError: true,
      );
      await _syncCurrentSession();
    } catch (error) {
      state = state.copyWith(lastError: error);
    }
  }

  Future<void> syncCurrentSession() async {
    await _syncCurrentSession();
  }

  Future<void> _syncAfterSessionChange() async {
    try {
      await _syncCurrentSession();
    } catch (error) {
      state = state.copyWith(lastError: error);
    }
  }

  Future<void> revokeCurrentDevice(MemberSession session) async {
    if (!_pushReady) {
      return;
    }
    try {
      // From here until the device registers as a guest, a push may still be
      // the member's, so the inbox keeps none.
      await _inboxRepository.saveRegistrationOwner(null);
      await _pushNotificationRepository.revokeCurrentDevice(
        session: session,
        installationId: await _platformService.installationId(),
      );
      state = state.copyWith(isRegistered: false);
    } catch (_) {
      // Local logout should continue even if token revocation fails.
    }
  }

  Future<void> _requestInitialPermissionIfNeeded() async {
    if (!_permissionService.isSupported) {
      return;
    }
    final preferences = ref.read(sharedPreferencesProvider);
    if (preferences.getBool(_firstPermissionRequestKey) == true) {
      return;
    }

    final currentStatus = await _permissionService.currentStatus();
    state = state.copyWith(permissionStatus: currentStatus);
    if (_allowsNotifications(currentStatus)) {
      await preferences.setBool(_firstPermissionRequestKey, true);
      return;
    }

    final requestedStatus = await _permissionService.requestStatus();
    state = state.copyWith(permissionStatus: requestedStatus);
    await preferences.setBool(_firstPermissionRequestKey, true);
  }

  Future<void> _syncCurrentSession({String? pushTokenOverride}) async {
    if (!_pushReady) {
      return;
    }
    final permissionStatus = await _permissionService.currentStatus();
    state = state.copyWith(permissionStatus: permissionStatus);
    if (!_allowsNotifications(permissionStatus)) {
      state = state.copyWith(isRegistered: false);
      return;
    }

    final pushToken = await _platformService.resolvePushToken(
      pushTokenOverride,
    );
    if (pushToken == null || pushToken.isEmpty) {
      state = state.copyWith(isRegistered: false);
      return;
    }

    final payload = PushDeviceRegistrationPayload(
      installationId: await _platformService.installationId(),
      platform: _platformService.platformValue(),
      provider: 'fcm',
      pushToken: pushToken,
      permissionStatus: permissionStatus,
      locale: PlatformDispatcher.instance.locale.toLanguageTag(),
    );
    final session = await _restoreSessionOrNull();
    final owner = localAccountKeyFor(session?.member.id);
    final inbox = _inboxRepository;
    if (inbox.registrationOwner != owner) {
      // Until the backend confirms the move, a push may be the old owner's.
      await inbox.saveRegistrationOwner(null);
    }
    if (session == null) {
      await _pushNotificationRepository.upsertGuestDevice(payload: payload);
    } else {
      await _pushNotificationRepository.upsertCurrentDevice(
        session: session,
        payload: payload,
      );
    }
    // Saved even if the session changed meanwhile: the backend now holds this
    // registration, so its pushes belong to [owner] until the next one lands.
    await inbox.saveRegistrationOwner(owner);
    state = state.copyWith(isRegistered: true, clearError: true);
  }

  bool _allowsNotifications(String permissionStatus) {
    return permissionStatus == 'authorized' ||
        permissionStatus == 'provisional';
  }

  Future<MemberSession?> _restoreSessionOrNull() async {
    try {
      return await ref.read(memberSessionProvider.future);
    } catch (_) {
      return null;
    }
  }
}
