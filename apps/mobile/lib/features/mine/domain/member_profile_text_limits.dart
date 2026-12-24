import '../../../core/identity/member_profile_field.dart';
import '../../../shared/domain/request_text_limit.dart';

export '../../../shared/domain/request_text_limit.dart';

/// The longest text [field] takes: `memberSelfUpdateRequestSchema` in
/// `packages/api_contracts`. The years and the joined date have none;
/// `checkMemberProfileChanges` checks their range and format.
RequestTextLimit? memberProfileTextLimit(MemberProfileField field) {
  return switch (field) {
    MemberProfileField.displayName => const RequestTextLimit(120),
    MemberProfileField.phone => const RequestTextLimit(40),
    MemberProfileField.address => const RequestTextLimit(240),
    MemberProfileField.emergencyContactName => const RequestTextLimit(120),
    MemberProfileField.emergencyContactPhone => const RequestTextLimit(60),
    MemberProfileField.faithStartYear ||
    MemberProfileField.baptizedYear ||
    MemberProfileField.joinedChurchAt => null,
  };
}

/// Throws [RequestTextTooLong] when a text in [changes] is longer than its
/// field takes, so a profile save sends nothing.
void checkMemberProfileTextLimits(Map<MemberProfileField, Object?> changes) {
  for (final MapEntry(key: field, :value) in changes.entries) {
    if (value is String) {
      memberProfileTextLimit(field)?.check(value);
    }
  }
}
