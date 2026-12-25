import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/member_session_repository.dart';
import '../../notifications/application/push_notifications_controller.dart';

final memberSignOutCoordinatorProvider = Provider<MemberSignOutCoordinator>(
  (ref) => MemberSignOutCoordinator(ref),
);

/// Ends the member session in the order the backend needs.
///
/// The device push registration is revoked while the member token is still
/// valid, and nothing registers the member again until the session ends; the
/// push controller then re-registers the device as a guest when it sees the
/// session end.
class MemberSignOutCoordinator {
  const MemberSignOutCoordinator(this._ref);

  final Ref _ref;

  Future<void> signOut() async {
    final session = await _ref.read(memberSessionProvider.future);
    Future<void> endSession() =>
        _ref.read(memberSessionProvider.notifier).signOut();
    if (session == null) {
      await endSession();
      return;
    }
    await _ref
        .read(pushNotificationsControllerProvider.notifier)
        .signOutDevice(session, endSession: endSession);
  }
}
