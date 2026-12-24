import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/member_session_repository.dart';
import '../data/member_federated_auth_service.dart';
import '../domain/member_federated_sign_in.dart';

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
