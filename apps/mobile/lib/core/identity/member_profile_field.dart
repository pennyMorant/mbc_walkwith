/// A self-service profile field the App may change
/// (`memberSelfUpdateRequestSchema` in `packages/api_contracts`). The name is
/// the request key.
///
/// A profile save sends only the fields the member changed, as a map from
/// field to value; the request is partial, so the backend keeps every other
/// field as it is and a save never writes an older copy back over it.
enum MemberProfileField {
  displayName,
  phone,
  address,
  faithStartYear,
  baptizedYear,
  joinedChurchAt,
  emergencyContactName,
  emergencyContactPhone;

  /// The request value for [value]: the display name is trimmed, other text
  /// is trimmed and clears the field when empty, and a year is a whole
  /// number or null to clear it.
  Object? requestValue(Object? value) {
    return switch (this) {
      displayName => (value as String).trim(),
      faithStartYear || baptizedYear => value as int?,
      _ => _nullableText(value as String?),
    };
  }
}

/// The `PATCH /member/profile` body for [changes].
Map<String, Object?> memberProfileChangesRequest(
  Map<MemberProfileField, Object?> changes,
) {
  return {
    for (final MapEntry(key: field, :value) in changes.entries)
      field.name: field.requestValue(value),
  };
}

String? _nullableText(String? value) {
  final clean = value?.trim();
  return clean == null || clean.isEmpty ? null : clean;
}
