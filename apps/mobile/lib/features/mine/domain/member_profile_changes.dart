import '../../../core/identity/member_profile_field.dart';
import 'member_profile_text_limits.dart';

export 'member_profile_text_limits.dart';

/// Whether [year] is one a profile year takes: `faithStartYear` and
/// `baptizedYear` in `memberSelfUpdateRequestSchema` (`packages/api_contracts`,
/// `min(1900)` and `max(2100)`). `bun run check:mobile-contract-limits`
/// finds this expression and compares its bounds with the contract.
bool isMemberProfileYear(int year) => year >= 1900 && year <= 2100;

/// A profile change `memberSelfUpdateRequestSchema` refuses; nothing was
/// sent.
sealed class MemberProfileChangeInvalid implements Exception {
  const MemberProfileChangeInvalid();
}

/// A blank display name: the name is required, at least one character once
/// trimmed.
final class MemberProfileNameRequired extends MemberProfileChangeInvalid {
  const MemberProfileNameRequired();

  @override
  String toString() => 'MemberProfileNameRequired';
}

/// A year that is not a whole number [isMemberProfileYear] takes, or a
/// joined date that is not a real `YYYY-MM-DD` calendar date
/// (`z.string().date()`).
final class MemberProfileDateInvalid extends MemberProfileChangeInvalid {
  const MemberProfileDateInvalid();

  @override
  String toString() => 'MemberProfileDateInvalid';
}

/// The request values for [edits], the fields the member edited as the
/// profile form holds them, once they pass the contract's rules, so a save
/// sends nothing the backend refuses.
///
/// Throws [MemberProfileNameRequired] for a blank name, then
/// [MemberProfileDateInvalid] for a year or joined date the contract does
/// not take, then [RequestTextTooLong] for a text longer than its field
/// takes. An empty year is null, which clears it.
Map<MemberProfileField, Object?> checkMemberProfileChanges(
  Map<MemberProfileField, String> edits,
) {
  if (edits[MemberProfileField.displayName]?.trim().isEmpty ?? false) {
    throw const MemberProfileNameRequired();
  }
  final changes = {
    for (final MapEntry(key: field, value: text) in edits.entries)
      field: switch (field) {
        MemberProfileField.faithStartYear ||
        MemberProfileField.baptizedYear => _year(text),
        MemberProfileField.joinedChurchAt => _date(text),
        _ => text,
      },
  };
  checkMemberProfileTextLimits(changes);
  return changes;
}

int? _year(String text) {
  final clean = text.trim();
  if (clean.isEmpty) {
    return null;
  }
  final year = int.tryParse(clean);
  if (year == null || !isMemberProfileYear(year)) {
    throw const MemberProfileDateInvalid();
  }
  return year;
}

String _date(String text) {
  final clean = text.trim();
  if (clean.isEmpty) {
    return text;
  }
  final match = RegExp(r'^(\d{4})-(\d{2})-(\d{2})$').firstMatch(clean);
  if (match == null) {
    throw const MemberProfileDateInvalid();
  }
  final year = int.parse(match.group(1)!);
  final month = int.parse(match.group(2)!);
  final day = int.parse(match.group(3)!);
  final parsed = DateTime.utc(year, month, day);
  if (parsed.year != year || parsed.month != month || parsed.day != day) {
    throw const MemberProfileDateInvalid();
  }
  return text;
}
