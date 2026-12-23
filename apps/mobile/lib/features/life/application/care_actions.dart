import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/member_session_repository.dart';
import '../data/care_repository.dart';

final careActionsProvider = Provider<CareActions>((ref) => CareActions(ref));

/// Pastoral care requests, which only signed-in members can send.
class CareActions {
  const CareActions(this._ref);

  final Ref _ref;

  Future<void> submit({
    required MemberSession session,
    required String title,
    required String body,
    required String privacyLevel,
  }) async {
    await _ref
        .read(careRepositoryProvider)
        .submitRequest(
          session: session,
          title: title,
          body: body,
          privacyLevel: privacyLevel,
        );
    _ref.invalidate(careRequestsProvider);
  }
}
