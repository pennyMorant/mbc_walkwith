import '../../../shared/domain/request_text_limit.dart';

export '../../../shared/domain/request_text_limit.dart';

/// `displayName`, `phone`, `interest` and `preferredLanguage` in
/// `newcomerCreateRequestSchema` (`packages/api_contracts`).
const newcomerNameLimit = RequestTextLimit(120);
const newcomerPhoneLimit = RequestTextLimit(60);
const newcomerInterestLimit = RequestTextLimit(2000);
const newcomerPreferredLanguageLimit = RequestTextLimit(32);

/// Why the backend would refuse a newcomer welcome form.
enum NewcomerFormProblem {
  nameMissing,
  nameTooLong,
  emailInvalid,
  phoneTooLong,
  interestTooLong,
  contactMissing,
}

/// A newcomer welcome form that breaks [NewcomerForm.problemFor]; nothing
/// was sent.
class NewcomerFormInvalid implements Exception {
  const NewcomerFormInvalid(this.problem);

  final NewcomerFormProblem problem;

  @override
  String toString() => 'NewcomerFormInvalid(${problem.name})';
}

/// The newcomer welcome form as filled in, trimmed. Empty optional fields
/// are null.
class NewcomerForm {
  NewcomerForm({
    required String displayName,
    required String preferredLanguage,
    String? email,
    String? phone,
    String? interest,
  }) : displayName = displayName.trim(),
       preferredLanguage = _languageTag(preferredLanguage),
       email = _blankToNull(email),
       phone = _blankToNull(phone),
       interest = _blankToNull(interest);

  final String displayName;

  /// The App's locale tag. The member cannot change it, so a tag longer than
  /// the schema accepts is not sent (the backend's default, empty) rather
  /// than refusing the form.
  final String preferredLanguage;
  final String? email;
  final String? phone;
  final String? interest;

  /// What `newcomerCreateRequestSchema` (`packages/api_contracts`) refuses:
  /// a missing or too long name, an email zod's `.email()` refuses, a too
  /// long phone or interest, and a form with no way to follow up. This
  /// installation's external user id is enough to follow up, so email and
  /// phone are optional whenever it is sent.
  NewcomerFormProblem? problemFor({required String? externalUserId}) {
    if (displayName.isEmpty) {
      return NewcomerFormProblem.nameMissing;
    }
    if (!newcomerNameLimit.fits(displayName)) {
      return NewcomerFormProblem.nameTooLong;
    }
    final email = this.email;
    if (email != null && !_zodEmail.hasMatch(email)) {
      return NewcomerFormProblem.emailInvalid;
    }
    if (!newcomerPhoneLimit.fits(phone)) {
      return NewcomerFormProblem.phoneTooLong;
    }
    if (!newcomerInterestLimit.fits(interest)) {
      return NewcomerFormProblem.interestTooLong;
    }
    final hasInstallation = externalUserId?.trim().isNotEmpty ?? false;
    if (!hasInstallation && email == null && phone == null) {
      return NewcomerFormProblem.contactMissing;
    }
    return null;
  }
}

String? _blankToNull(String? value) {
  final trimmed = value?.trim();
  return trimmed == null || trimmed.isEmpty ? null : trimmed;
}

String _languageTag(String value) {
  final trimmed = value.trim();
  return newcomerPreferredLanguageLimit.fits(trimmed) ? trimmed : '';
}

/// zod 3's `.email()` pattern (`emailRegex` in zod's `v3/types`), the check
/// `newcomerCreateRequestSchema` runs: ASCII local part without leading,
/// trailing or doubled dots, ASCII domain labels and a top-level domain of
/// at least two letters.
final _zodEmail = RegExp(
  r"^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-\.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$",
  caseSensitive: false,
);
