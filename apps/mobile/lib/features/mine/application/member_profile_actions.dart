import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/member_session_repository.dart';
import '../domain/member_profile_changes.dart';
import 'member_profile_form_values.dart';

export 'member_profile_form_values.dart';

final memberProfileActionsProvider = Provider<MemberProfileActions>(
  (ref) => MemberProfileActions(ref),
);

/// Saves the signed-in member's self-service profile through the session
/// owner, which adopts the backend's canonical profile.
class MemberProfileActions {
  const MemberProfileActions(this._ref);

  final Ref _ref;

  /// Saves the fields of [edited] that differ from [loaded], the values the
  /// form was filled with, and returns the canonical profile. Fields the
  /// member did not edit are not sent, so a profile that changed since the
  /// form was filled (the startup check, an admin edit) keeps them.
  ///
  /// Sends nothing for a change the contract refuses
  /// ([checkMemberProfileChanges]): throws [MemberProfileChangeInvalid] for
  /// a blank name or a year or date it does not take, and
  /// [RequestTextTooLong] for a text longer than its field takes. Throws
  /// [MemberSignInRequired] when the member the form was filled for is no
  /// longer signed in. A failure is rethrown for the screen to show; an
  /// unexpected one is reported, and so is the backend's `validation_failed`
  /// (`reportFormSubmitFailure`): its request schema refused what these
  /// checks let through.
  Future<MemberProfile> save({
    required MemberProfileFormValues loaded,
    required MemberProfileFormValues edited,
  }) async {
    final changes = checkMemberProfileChanges(edited.editsFrom(loaded));
    final errorReporter = _ref.read(appErrorReporterProvider);
    try {
      final session = await requireCurrentMember(_ref);
      if (session.member.id != loaded.memberId) {
        throw const MemberSignInRequired();
      }
      if (changes.isEmpty) {
        final current = await _ref.read(memberSessionProvider.future);
        return current?.member ?? session.member;
      }
      final updated = await _ref
          .read(memberSessionProvider.notifier)
          .updateProfile(session, changes);
      return updated.member;
    } catch (error, stack) {
      errorReporter.reportFormSubmitFailure(
        error,
        stack,
        context: 'saving the member profile',
      );
      rethrow;
    }
  }
}
