import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/life_action_error_message.dart';
import '../application/serving_actions.dart';

/// The message for a failed serving response or check-in. A refusal
/// because the assignment changed ([servingAssignmentChanged]) has its own
/// copy, not the backend's English text: `ServingActions` has already
/// reloaded the schedule, which now shows what changed.
String servingActionErrorMessage(AppLocalizations l10n, Object error) {
  if (servingAssignmentChanged(error)) {
    return l10n.servingAssignmentChangedError;
  }
  return lifeActionErrorMessage(
    error,
    fallback: l10n.lifeActionError,
    signInRequired: l10n.servingSignInRequired,
  );
}
