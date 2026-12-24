import '../../../core/api/api_error.dart';
import '../../../l10n/app_localizations.dart';
import '../application/reading_plan_actions.dart';

/// The message for a reading plan write that failed.
///
/// A refusal that trying again cannot change says what happened instead of
/// "try again": the plan no longer takes check-ins, or it changed since the
/// screen loaded it. `ReadingPlanActions` already refreshed the plans for
/// those. Any other answer from the server shows its message.
String readingPlanActionErrorMessage(AppLocalizations l10n, Object error) {
  if (error is! ApiError) {
    return l10n.readingPlanActionError;
  }
  if (error.hasCode(const {'reading_plan_progress_closed'})) {
    return l10n.readingPlanProgressClosedError;
  }
  if (error.hasCode(const {'reading_plan_assignment_transition_invalid'}) ||
      error.nextAction == readingPlanRefreshAction) {
    return l10n.readingPlanChangedError;
  }
  return error.userMessage ?? l10n.readingPlanActionError;
}
