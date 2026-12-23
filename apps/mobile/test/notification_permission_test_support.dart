import 'package:mbc_walkwith/features/notifications/data/system_notification_permission_service.dart';
import 'package:mbc_walkwith/features/notifications/domain/push_device.dart';

/// The system's notification permission for this App, set by the test.
/// [requestStatus] answers with [afterRequest], as the system prompt would.
class FakeNotificationPermissions
    implements SystemNotificationPermissionService {
  FakeNotificationPermissions({
    this.status = PushPermissionStatus.authorized,
    this.afterRequest,
  });

  PushPermissionStatus status;
  PushPermissionStatus? afterRequest;
  int requestCount = 0;
  int openSettingsCount = 0;

  @override
  bool get isSupported => true;

  @override
  Future<PushPermissionStatus> currentStatus() async => status;

  @override
  Future<PushPermissionStatus> requestStatus() async {
    requestCount += 1;
    status = afterRequest ?? status;
    return status;
  }

  @override
  Future<void> openSettings() async {
    openSettingsCount += 1;
  }
}
