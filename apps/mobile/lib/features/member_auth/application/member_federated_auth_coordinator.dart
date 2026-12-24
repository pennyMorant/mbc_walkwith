import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/member_session_repository.dart';
import '../data/member_federated_auth_service.dart';
import '../domain/member_federated_sign_in.dart';

/// Whether this build can sign in with Google or Apple: the sign-in pages
/// show the buttons only then. It does not change while the App runs.
final memberFederatedAuthAvailableProvider = Provider<bool>(
  (ref) => ref.watch(memberFederatedAuthServiceProvider).isAvailable,
);

final memberFederatedAuthCoordinatorProvider =
    Provider<MemberFederatedAuthCoordinator>(
      (ref) => MemberFederatedAuthCoordinator(ref),
    );

class MemberFederatedAuthCoordinator {
  const MemberFederatedAuthCoordinator(this._ref);

  final Ref _ref;

  Future<MemberRegistrationResult> signIn(
    MemberFederatedProvider provider,
  ) async {
    final idToken = await _ref
        .read(memberFederatedAuthServiceProvider)
        .obtainIdToken(provider);
    return _ref
        .read(memberSessionProvider.notifier)
        .signInWithFirebase(idToken: idToken);
  }
}
