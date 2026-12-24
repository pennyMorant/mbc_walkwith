import '../../../core/api/api_error.dart';
import '../../../core/identity/current_member.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/domain/request_text_limit.dart';
import '../application/event_registration_already_exists.dart';
import 'event_error_fallback_message.dart';

/// The message for a failed registration, registration change or
/// cancellation. Stable codes are in `backend/src/modules/life/
/// event_registration_errors.ts`; an expired or missing member session
/// arrives with category `authentication_required`. A note longer than the
/// backend accepts was not sent ([RequestTextTooLong]); `validation_failed`
/// is the request schema refusing what the App's checks let through, and its
/// message is developer text.
///
/// A repeat registration the backend refused
/// ([EventRegistrationAlreadyExists]) points to Save changes only while the
/// post the action reloaded shows a registration the member can still change
/// there, not once checked in or after the deadline.
String eventRegistrationErrorMessage(AppLocalizations l10n, Object error) {
  if (error is MemberSignInRequired) {
    return l10n.eventRegistrationSignInBody;
  }
  if (error is RequestTextTooLong) {
    return l10n.textTooLongError(error.max);
  }
  // The backend answered, but not in a way the App can read: the change may
  // have been committed, so the member checks the registration on the
  // reloaded post (`LifePostActions`) instead of being told it failed.
  if (error is FormatException) {
    return l10n.eventRegistrationUnconfirmed;
  }
  if (error is! ApiError) {
    return l10n.eventRegistrationFailed;
  }
  if (error.isAuthenticationRequired) {
    return l10n.eventRegistrationSignInBody;
  }
  final message = switch (error.code) {
    'event_not_found' => l10n.eventRegistrationUnavailable,
    'event_capacity_full' => l10n.eventRegistrationFull,
    'event_not_open' => l10n.eventRegistrationClosed,
    'event_party_size_invalid' => l10n.eventRegistrationPartySizeInvalid,
    'registration_not_found' => l10n.eventRegistrationNotFound,
    'registration_already_exists' => _alreadyRegistered(l10n, error),
    'check_in_not_allowed' => l10n.eventRegistrationCheckInLocked,
    ApiError.validationFailedCode => l10n.formRequestInvalidError,
    _ => null,
  };
  return message ??
      eventErrorFallbackMessage(
        l10n,
        error,
        fallback: l10n.eventRegistrationFailed,
      );
}

String _alreadyRegistered(AppLocalizations l10n, ApiError error) {
  final current = error is EventRegistrationAlreadyExists
      ? error.current
      : null;
  return (current?.canUpdateRegistrationAt(DateTime.now()) ?? false)
      ? l10n.eventRegistrationAlreadyRegistered
      : l10n.eventRegistrationAlreadyRegisteredUnchanged;
}
