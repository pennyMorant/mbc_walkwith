import '../../../core/identity/member_session_repository.dart';

/// The self-service profile fields as the profile form holds them: text, for
/// one member.
class MemberProfileFormValues {
  const MemberProfileFormValues({
    required this.memberId,
    required this.displayName,
    required this.phone,
    required this.address,
    required this.faithStartYear,
    required this.baptizedYear,
    required this.joinedChurchAt,
    required this.emergencyContactName,
    required this.emergencyContactPhone,
  });

  factory MemberProfileFormValues.fromProfile(MemberProfile member) {
    return MemberProfileFormValues(
      memberId: member.id,
      displayName: member.displayName,
      phone: member.phone ?? '',
      address: member.address ?? '',
      faithStartYear: member.faithStartYear?.toString() ?? '',
      baptizedYear: member.baptizedYear?.toString() ?? '',
      joinedChurchAt: member.joinedChurchAt ?? '',
      emergencyContactName: member.emergencyContactName ?? '',
      emergencyContactPhone: member.emergencyContactPhone ?? '',
    );
  }

  final String memberId;
  final String displayName;
  final String phone;
  final String address;
  final String faithStartYear;
  final String baptizedYear;
  final String joinedChurchAt;
  final String emergencyContactName;
  final String emergencyContactPhone;

  Map<MemberProfileField, String> get _texts => {
    MemberProfileField.displayName: displayName,
    MemberProfileField.phone: phone,
    MemberProfileField.address: address,
    MemberProfileField.faithStartYear: faithStartYear,
    MemberProfileField.baptizedYear: baptizedYear,
    MemberProfileField.joinedChurchAt: joinedChurchAt,
    MemberProfileField.emergencyContactName: emergencyContactName,
    MemberProfileField.emergencyContactPhone: emergencyContactPhone,
  };

  /// The fields whose text differs from [loaded], the values the form was
  /// filled with, ignoring surrounding spaces. A field the member did not
  /// edit is left out, even when the profile changed since it was loaded.
  Map<MemberProfileField, Object?> changesFrom(MemberProfileFormValues loaded) {
    final before = loaded._texts;
    return {
      for (final MapEntry(key: field, value: text) in _texts.entries)
        if (text.trim() != before[field]!.trim()) field: _value(field, text),
    };
  }

  static Object? _value(MemberProfileField field, String text) {
    return switch (field) {
      MemberProfileField.faithStartYear ||
      MemberProfileField.baptizedYear => int.tryParse(text.trim()),
      _ => text,
    };
  }

  @override
  bool operator ==(Object other) =>
      other is MemberProfileFormValues &&
      other.memberId == memberId &&
      other.displayName == displayName &&
      other.phone == phone &&
      other.address == address &&
      other.faithStartYear == faithStartYear &&
      other.baptizedYear == baptizedYear &&
      other.joinedChurchAt == joinedChurchAt &&
      other.emergencyContactName == emergencyContactName &&
      other.emergencyContactPhone == emergencyContactPhone;

  @override
  int get hashCode => Object.hash(
    memberId,
    displayName,
    phone,
    address,
    faithStartYear,
    baptizedYear,
    joinedChurchAt,
    emergencyContactName,
    emergencyContactPhone,
  );
}
