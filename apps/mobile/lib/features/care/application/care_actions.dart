import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_member.dart';
import '../data/care_repository.dart';
import '../domain/care_request.dart';
import 'care_requests_provider.dart';

final careActionsProvider = Provider<CareActions>((ref) => CareActions(ref));

/// Pastoral care requests, which only signed-in members can send.
class CareActions {
  const CareActions(this._ref);

  final Ref _ref;

  /// Sends the request as the member signed in when it is submitted, after
  /// session restore. Throws [MemberSignInRequired] for a guest and
  /// [RequestTextTooLong] for a title or body longer than the backend
  /// accepts, sending nothing.
  Future<void> submit({
    required String title,
    required String body,
    required CarePrivacyLevel privacyLevel,
  }) async {
    careRequestTitleLimit.check(title);
    careRequestBodyLimit.check(body);
    final session = await requireCurrentMember(_ref);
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
