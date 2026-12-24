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
    required String Function() contentLocale,
  }) : _backend = backend,
       _inbox = inbox,
       _platform = platform,
       _contentLocale = contentLocale;

  final PushNotificationRepository _backend;
  final PushNotificationInboxRepository _inbox;
  final PushNotificationPlatformService _platform;

  /// The App's content locale (`appContentLocaleProvider`), read when a
  /// payload is built: pushes arrive in the language requests are sent in.
  final String Function() _contentLocale;

  /// What this device sends with [permissionStatus], for [pushTokenOverride]
  /// (a refreshed FCM token) or the platform's current token. Null when the
  /// platform has no token.
  Future<PushDeviceRegistrationPayload?> payload({
    required PushPermissionStatus permissionStatus,
    String? pushTokenOverride,
  }) async {
    final pushToken = await _platform.resolvePushToken(pushTokenOverride);
    if (pushToken == null || pushToken.isEmpty) {
      return null;
    }
    return PushDeviceRegistrationPayload(
      installationId: await _platform.installationId(),
      platform: _platform.devicePlatform(),
      provider: PushDeviceProvider.fcm,
      pushToken: pushToken,
      permissionStatus: permissionStatus,
      locale: _contentLocale(),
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
