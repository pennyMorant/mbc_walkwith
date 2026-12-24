import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_error.dart';
import '../../../core/api/submission_id.dart';
import '../../../core/identity/current_identity.dart';
import '../data/newcomer_repository.dart';
import '../domain/newcomer_form.dart';
import '../domain/newcomer_submission.dart';

final newcomerActionsProvider = Provider<NewcomerActions>(
  (ref) => NewcomerActions(ref),
);

/// The newcomer welcome form, from guests and members.
class NewcomerActions {
  const NewcomerActions(this._ref);

  final Ref _ref;

  /// Sends [form] as whoever uses the App when it is submitted: it waits for
  /// session restore, so a member is never sent as a guest, and always
  /// identifies this installation. Throws [NewcomerFormInvalid], with
  /// nothing sent, for a form the backend would refuse.
  ///
  /// [submission] is the form's: a retry of a failed or unanswered send
  /// sends its id again, so the backend makes one profile, and a sent form
  /// moves it to the form's next submission. The backend's refusal of the id
  /// as already sent with other details ([ApiError.isSubmissionConflict]) is
  /// thrown for the form; the App shows no newcomer data to read again.
  Future<NewcomerSubmission> submit(
    NewcomerForm form, {
    required SubmissionId submission,
  }) async {
    final repository = _ref.read(newcomerRepositoryProvider);
    final identity = await _ref.read(currentIdentityProvider.future);
    final problem = form.problemFor(externalUserId: identity.externalUserId);
    if (problem != null) {
      throw NewcomerFormInvalid(problem);
    }
    final sent = await repository.submitNewcomer(
      identity: NewcomerIdentity(
        externalUserId: identity.externalUserId,
        session: identity.session,
      ),
      clientRequestId: submission.value,
      displayName: form.displayName,
      preferredLanguage: form.preferredLanguage,
      email: form.email,
      phone: form.phone,
      interest: form.interest,
    );
    submission.next();
    return sent;
  }
}
