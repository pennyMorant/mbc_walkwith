/// Why the backend would refuse a newcomer welcome form.
enum NewcomerFormProblem { nameMissing, emailInvalid, contactMissing }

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
    required this.preferredLanguage,
    String? email,
    String? phone,
    String? interest,
  }) : displayName = displayName.trim(),
       email = _blankToNull(email),
       phone = _blankToNull(phone),
       interest = _blankToNull(interest);

  final String displayName;
  final String preferredLanguage;
  final String? email;
  final String? phone;
  final String? interest;

  /// What `newcomerCreateRequestSchema` (`packages/api_contracts`) refuses:
  /// a missing name, an email that is not one, and a form with no way to
  /// follow up. This installation's external user id is enough to follow
  /// up, so email and phone are optional whenever it is sent.
  NewcomerFormProblem? problemFor({required String? externalUserId}) {
    if (displayName.isEmpty) {
      return NewcomerFormProblem.nameMissing;
    }
    final email = this.email;
    if (email != null && !_looksLikeEmail(email)) {
      return NewcomerFormProblem.emailInvalid;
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

bool _looksLikeEmail(String value) {
  return RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(value);
}
