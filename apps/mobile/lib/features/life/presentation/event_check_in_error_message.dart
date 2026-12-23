import '../../../core/api/api_error.dart';
import '../../../core/identity/current_member.dart';
import '../../../l10n/app_localizations.dart';

String eventCheckInErrorMessage(AppLocalizations l10n, Object error) {
  // Check-in has its own sign-in copy; registration copy talks about
  // registering, which is not what the member is doing here.
  if (error is MemberSignInRequired) {
    return l10n.eventCheckInScanSignInRequired;
  }
  if (error is! ApiError) {
    return l10n.eventRegistrationUnavailable;
  }
  return switch (error.code) {
    'event_check_in_code_invalid' => l10n.eventCheckInQrInvalid,
    'event_check_in_code_expired' => l10n.eventCheckInQrExpired,
    'event_check_in_code_disabled' => l10n.eventCheckInQrDisabled,
    'registration_not_found' => l10n.eventCheckInQrRegistrationRequired,
    'event_not_found' => l10n.eventRegistrationUnavailable,
    'event_not_open' => l10n.eventRegistrationClosed,
    'authentication_required' ||
    'auth_required' => l10n.eventCheckInScanSignInRequired,
    _ => l10n.eventRegistrationUnavailable,
  };
}
