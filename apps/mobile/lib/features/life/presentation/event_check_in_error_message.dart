import '../../../core/api/api_error.dart';
import '../../../core/identity/current_member.dart';
import '../../../l10n/app_localizations.dart';
import 'event_error_fallback_message.dart';

/// The message for a failed QR check-in. Stable codes are in
/// `backend/src/modules/life/event_registration_errors.ts`; an expired or
/// missing member session arrives with category `authentication_required`.
String eventCheckInErrorMessage(AppLocalizations l10n, Object error) {
  // Check-in has its own sign-in copy; registration copy talks about
  // registering, which is not what the member is doing here.
  if (error is MemberSignInRequired) {
    return l10n.eventCheckInScanSignInRequired;
  }
  // The backend answered, but not in a way the App can read: the check-in
  // may have been recorded, so the member looks at the event (reloaded by
  // `LifePostActions`) instead of scanning again.
  if (error is FormatException) {
    return l10n.eventCheckInUnconfirmed;
  }
  if (error is! ApiError) {
    return l10n.eventCheckInFailed;
  }
  if (error.isAuthenticationRequired) {
    return l10n.eventCheckInScanSignInRequired;
  }
  final message = switch (error.code) {
    'event_check_in_code_invalid' => l10n.eventCheckInQrInvalid,
    // The only field the scan sends is the code; the request schema refuses
    // one too short or too long to be the church's (4 to 512 characters).
    ApiError.validationFailedCode => l10n.eventCheckInQrInvalid,
    'event_check_in_code_expired' => l10n.eventCheckInQrExpired,
    'event_check_in_code_disabled' => l10n.eventCheckInQrDisabled,
    'registration_not_found' => l10n.eventCheckInQrRegistrationRequired,
    'check_in_not_allowed' => _checkInNotAllowed(l10n, error),
    'event_not_found' => l10n.eventRegistrationUnavailable,
    'event_not_open' => l10n.eventRegistrationClosed,
    _ => null,
  };
  return message ??
      eventErrorFallbackMessage(l10n, error, fallback: l10n.eventCheckInFailed);
}

/// The backend refuses member check-in outside the event's check-in window
/// and says which side of it the scan was on.
String _checkInNotAllowed(AppLocalizations l10n, ApiError error) {
  return switch (error.evidence['reason']) {
    'before_window' => l10n.eventCheckInNotOpenYet,
    'after_window' => l10n.eventCheckInWindowClosed,
    _ => l10n.eventCheckInNotAllowed,
  };
}
