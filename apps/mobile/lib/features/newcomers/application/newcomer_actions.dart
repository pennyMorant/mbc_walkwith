import 'package:flutter_riverpod/flutter_riverpod.dart';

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
  Future<NewcomerSubmission> submit(NewcomerForm form) async {
    final repository = _ref.read(newcomerRepositoryProvider);
    final identity = await _ref.read(currentIdentityProvider.future);
    final problem = form.problemFor(externalUserId: identity.externalUserId);
    if (problem != null) {
      throw NewcomerFormInvalid(problem);
    }
    return repository.submitNewcomer(
      identity: NewcomerIdentity(
        externalUserId: identity.externalUserId,
        session: identity.session,
      ),
      displayName: form.displayName,
      preferredLanguage: form.preferredLanguage,
      email: form.email,
      phone: form.phone,
      interest: form.interest,
    );
  }
}
