import 'package:mbc_walkwith/features/notifications/data/system_notification_permission_service.dart';
import 'package:mbc_walkwith/features/notifications/domain/push_device.dart';

/// The system's notification permission for this App, set by the test. The
/// system only says allowed ([PushPermissionStatus.authorized]) or not
/// ([PushPermissionStatus.denied]). [requestStatus] answers with
/// [afterRequest], as the system prompt would.
class FakeNotificationPermissions
    implements SystemNotificationPermissionService {
  FakeNotificationPermissions({
    this.status = PushPermissionStatus.authorized,
    this.afterRequest,
    this.supported = true,
  });

  PushPermissionStatus status;
  PushPermissionStatus? afterRequest;
  final bool supported;

  /// Thrown by the next reads and requests while set.
  Object? failure;

  /// Thrown by the next requests while set, as a prompt that cannot show.
  Object? requestFailure;
  int readCount = 0;
  int requestCount = 0;
  int openSettingsCount = 0;

  @override
  bool get isSupported => supported;

  @override
  Future<PushPermissionStatus> currentStatus() async {
    readCount += 1;
    if (failure case final error?) throw error;
    return status;
  }

  @override
  Future<PushPermissionStatus> requestStatus() async {
    requestCount += 1;
    if (failure ?? requestFailure case final error?) throw error;
    status = afterRequest ?? status;
    return status;
  }

  @override
  Future<void> openSettings() async {
    openSettingsCount += 1;
  }
}
