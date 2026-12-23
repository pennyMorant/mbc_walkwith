import 'dart:ui';

import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_session_repository.dart';
import '../data/push_notification_inbox_repository.dart';
import '../data/push_notification_platform_service.dart';
import '../data/push_notification_repository.dart';
import '../domain/push_device.dart';

/// Moves this device's backend push registration and the inbox's
/// registration owner together, so the inbox keeps pushes only for the
/// account the backend last confirmed.
///
/// It does not order its calls; `PushNotificationsController` runs each one
/// through its `PushRegistrationQueue`.
class PushDeviceRegistrar {
  const PushDeviceRegistrar({
    required PushNotificationRepository backend,
    required PushNotificationInboxRepository inbox,
    required PushNotificationPlatformService platform,
  }) : _backend = backend,
       _inbox = inbox,
       _platform = platform;

  final PushNotificationRepository _backend;
  final PushNotificationInboxRepository _inbox;
  final PushNotificationPlatformService _platform;

  /// What this device sends for [pushToken] with [permissionStatus].
  Future<PushDeviceRegistrationPayload> payload({
    required String pushToken,
    required PushPermissionStatus permissionStatus,
  }) async {
    return PushDeviceRegistrationPayload(
      installationId: await _platform.installationId(),
      platform: _platform.devicePlatform(),
      provider: PushDeviceProvider.fcm,
      pushToken: pushToken,
      permissionStatus: permissionStatus,
      locale: PlatformDispatcher.instance.locale.toLanguageTag(),
    );
  }

  /// Registers the device for [session], or as a guest when it is null.
  Future<void> register(
    MemberSession? session,
    PushDeviceRegistrationPayload payload,
  ) async {
    final owner = localAccountKeyFor(session?.member.id);
    if (_inbox.registrationOwner != owner) {
      // Until the backend confirms the move, a push may be the old owner's.
      await _inbox.saveRegistrationOwner(null);
    }
    if (session == null) {
      await _backend.upsertGuestDevice(payload: payload);
    } else {
      await _backend.upsertCurrentDevice(session: session, payload: payload);
    }
    // Saved even if the session changed meanwhile: the backend now holds this
    // registration, so its pushes belong to [owner] until the next one lands.
    await _inbox.saveRegistrationOwner(owner);
  }

  /// Revokes [session]'s registration of this device.
  Future<void> revoke(MemberSession session) async {
    // From here until the device registers as a guest, a push may still be
    // the member's, so the inbox keeps none.
    await _inbox.saveRegistrationOwner(null);
    await _backend.revokeCurrentDevice(
      session: session,
      installationId: await _platform.installationId(),
    );
  }
}
