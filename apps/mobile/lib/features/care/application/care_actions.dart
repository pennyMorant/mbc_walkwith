import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_error.dart';
import '../../../core/api/submission_id.dart';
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
  ///
  /// [submission] is the form's: a retry of a failed or unanswered send
  /// sends its id again, so the backend makes the request once, and a sent
  /// request moves it to the form's next submission. A refusal that asks to
  /// refresh ([ApiError.asksToRefresh], such as the id already sent with
  /// other details, [ApiError.isSubmissionConflict]) reads the member's care
  /// requests again; the error is rethrown for the form.
  Future<void> submit({
    required SubmissionId submission,
    required String title,
    required String body,
    required CarePrivacyLevel privacyLevel,
  }) async {
    careRequestTitleLimit.check(title);
    careRequestBodyLimit.check(body);
    final session = await requireCurrentMember(_ref);
    try {
      await _ref
          .read(careRepositoryProvider)
          .submitRequest(
            session: session,
            clientRequestId: submission.value,
            title: title,
            body: body,
            privacyLevel: privacyLevel,
          );
    } on ApiError catch (error) {
      if (error.asksToRefresh) {
        _ref.invalidate(careRequestsProvider);
      }
      rethrow;
    }
    submission.next();
    _ref.invalidate(careRequestsProvider);
  }
}
