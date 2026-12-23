import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_session_repository.dart';
import '../../../core/storage/shared_preferences_provider.dart';
import '../data/push_notification_inbox_repository.dart';
import '../data/push_notification_platform_service.dart';
import '../data/push_notification_repository.dart';
import '../data/system_notification_permission_service.dart';
import 'notification_opener.dart';
import 'push_device_registrar.dart';
import 'push_notifications_state.dart';
import 'push_permission_requests.dart';
import 'push_platform_starter.dart';
import 'push_registration_queue.dart';
import 'push_session_change.dart';

export 'push_notifications_state.dart';

final pushNotificationsControllerProvider =
    NotifierProvider<PushNotificationsController, PushNotificationsState>(
      PushNotificationsController.new,
    );

class PushNotificationsController extends Notifier<PushNotificationsState> {
  bool _started = false;

  late final _platform = PushPlatformStarter(
    () => ref.read(pushNotificationPlatformServiceProvider),
  );

  /// Guest and member upserts and the member revoke, in order.
  late final _registrations = PushRegistrationQueue(isOpen: () => ref.mounted);

  /// The access token [signOutDevice] revoked, until its session ends.
  String? _signingOutToken;

  /// Read in [build], so no failure after an await reads `ref`.
  late AppErrorReporter _reporter;

  PushNotificationInboxRepository get _inboxRepository =>
      ref.read(pushNotificationInboxRepositoryProvider);

  PushDeviceRegistrar get _registrar => PushDeviceRegistrar(
    backend: ref.read(pushNotificationRepositoryProvider),
    inbox: _inboxRepository,
    platform: _platform.service,
  );

  PushPermissionRequests get _permissionRequests => PushPermissionRequests(
    permissions: _permissionService,
    preferences: ref.read(sharedPreferencesProvider),
  );

  SystemNotificationPermissionService get _permissionService =>
      ref.read(systemNotificationPermissionServiceProvider);

  @override
  PushNotificationsState build() {
    _reporter = ref.read(appErrorReporterProvider);
    // Sign-in, account switch, sign-out, and server-side expiry all change the
    // session here, so the device registration follows the session owner
    // instead of each auth screen re-syncing it.
    ref.listen<AsyncValue<MemberSession?>>(memberSessionProvider, (
      previous,
      next,
    ) {
      if (next.isLoading || keepsSettledSession(previous, next)) {
        return;
      }
      if (!next.hasError) {
        // Sign-in, sign-out and expiry, whether or not a screen shows the
        // inbox and whether or not this device registers for pushes.
        unawaited(
          _inboxRepository.switchAccount(
            localAccountKeyFor(next.value?.member.id),
          ),
        );
      }
      unawaited(_syncRecordingFailure());
    });
    ref.onDispose(() => unawaited(_platform.dispose()));
    return PushNotificationsState.initial;
  }

  /// Asks for notification permission on the first start, then starts the
  /// platform push service and registers. A push opened from the system
  /// tray goes to [NotificationOpener].
  Future<void> start() async {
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
        await _permissionRequests.askOnFirstStart(
          (status) => state = state.copyWith(permissionStatus: status),
        );
      } catch (error, stack) {
        _fail(error, stack, 'reading notification permission');
      }
    }

    try {
      final startResult = await _platform.start(
        onRoute: ref.read(notificationOpenerProvider).open,
        // The platform service does not await this, so a failed upsert
        // lands in state as it does for a session change.
        onTokenRefresh: (token) =>
            _syncRecordingFailure(pushTokenOverride: token),
      );
      if (!startResult.supported) {
        state = state.copyWith(
          lastError: startResult.setupError,
          isRegistered: false,
        );
        return;
      }
      await _syncCurrentSession();
    } catch (error, stack) {
      // The next resume or registration starts again.
      _fail(error, stack, 'starting push notifications');
    }
  }

  Future<void> requestPermissionAndSync() async {
    if (!_permissionService.isSupported) {
      return;
    }
    state = state.copyWith(isLoading: true, clearError: _platform.isReady);
    try {
      final permissionStatus = await _permissionRequests.askNow();
      state = state.copyWith(permissionStatus: permissionStatus);
      await _syncCurrentSession();
    } catch (error, stack) {
      _fail(error, stack, 'requesting notification permission');
    } finally {
      state = state.copyWith(isLoading: false);
    }
  }

  Future<void> openSystemNotificationSettingsAndRefresh() async {
    if (!_permissionService.isSupported) {
      return;
    }
    state = state.copyWith(isLoading: true, clearError: _platform.isReady);
    try {
      await _permissionService.openSettings();
      await refreshPermissionAndSync();
    } catch (error, stack) {
      _fail(error, stack, 'opening notification settings');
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
      // A failed start keeps its error; the sync below starts again.
      state = state.copyWith(
        permissionStatus: permissionStatus,
        clearError: _platform.isReady,
      );
      await _syncCurrentSession();
    } catch (error, stack) {
      _fail(error, stack, 'syncing push notifications');
    }
  }

  /// Registers again, for example after a locale change; failures go to state.
  Future<void> syncCurrentSession() async {
    await _syncRecordingFailure();
  }

  /// For callers that do not await the registration: a session change, a
  /// locale change, or an FCM token refresh. A failure lands in
  /// [PushNotificationsState.lastError] instead of being lost.
  Future<void> _syncRecordingFailure({String? pushTokenOverride}) async {
    try {
      await _syncCurrentSession(pushTokenOverride: pushTokenOverride);
    } catch (error, stack) {
      _fail(error, stack, 'registering for push notifications');
    }
  }

  /// Shows [error] in state and reports it unless it is expected: a backend
  /// answer, or a failed session restore its owner reported.
  void _fail(Object error, StackTrace stack, String context) {
    _reporter.reportUnlessExpected(error, stack, context: context);
    if (ref.mounted) {
      state = state.copyWith(lastError: error);
    }
  }

  /// Revokes [session]'s device registration, then ends the session with
  /// [endSession]. No registration runs for [session] in between: an FCM
  /// token refresh, a resume or a locale change while the logout is out
  /// would register the member again after the revoke. The session change
  /// queues the guest upsert; if [endSession] fails, the member is still
  /// signed in and registers again.
  Future<void> signOutDevice(
    MemberSession session, {
    required Future<void> Function() endSession,
  }) async {
    _signingOutToken = session.accessToken;
    try {
      await _revokeCurrentDevice(session);
      await endSession();
    } catch (_) {
      // The session did not end, so the member registers again.
      _signingOutToken = null;
      unawaited(_syncRecordingFailure());
      rethrow;
    } finally {
      _signingOutToken = null;
    }
  }

  /// Queued after any upsert under way, which could otherwise land after it.
  Future<void> _revokeCurrentDevice(MemberSession session) async {
    if (!_platform.isReady) {
      return;
    }
    try {
      await _registrations.run(() async {
        await _registrar.revoke(session);
        state = state.copyWith(isRegistered: false);
      });
    } catch (error, stack) {
      // Local logout continues even if the backend revoke fails.
      _reporter.reportUnlessExpected(
        error,
        stack,
        context: 'revoking the push registration',
      );
    }
  }

  /// Registers whoever uses the App when the step runs. Every session change
  /// queues one, so the last registration matches the latest session. A
  /// platform start that failed starts again first.
  Future<void> _syncCurrentSession({String? pushTokenOverride}) async {
    if (!_platform.isReady) {
      await _platform.ensureStarted();
    }
    await _registrations.run(
      () => _registerCurrentSession(pushTokenOverride: pushTokenOverride),
    );
  }

  Future<void> _registerCurrentSession({String? pushTokenOverride}) async {
    if (!_platform.isReady) {
      return;
    }
    final permissionStatus = await _permissionService.currentStatus();
    state = state.copyWith(permissionStatus: permissionStatus);
    if (!permissionStatus.allowsNotifications) {
      // Nothing to register, so no earlier failure applies.
      state = state.copyWith(isRegistered: false, clearError: true);
      return;
    }

    final registrar = _registrar;
    final payload = await registrar.payload(
      permissionStatus: permissionStatus,
      pushTokenOverride: pushTokenOverride,
    );
    if (payload == null) {
      state = state.copyWith(isRegistered: false);
      return;
    }
    // A failed restore throws and skips registration, including a stored
    // session secure storage cannot read: the stored session is kept, so the
    // backend and the inbox keep the last owner rather than moving a member's
    // pushes to a guest. Every caller records the error in lastError; its
    // owner reported it.
    final session = await ref.read(currentMemberProvider.future);
    if (session != null && session.accessToken == _signingOutToken) {
      // Revoked for sign-out; the guest upsert follows the session change.
      return;
    }
    await registrar.register(session, payload);
    state = state.copyWith(isRegistered: true, clearError: true);
  }
}
