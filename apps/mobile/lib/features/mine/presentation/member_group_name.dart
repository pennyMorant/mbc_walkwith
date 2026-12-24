import '../../../core/identity/member_session_repository.dart';
import '../../../l10n/app_localizations.dart';
import '../../groups/domain/ministry_group.dart';

/// The name of [member]'s group among [groups], the groups the member
/// belongs to: their fellowship group, otherwise the first group they are
/// active in. Null when none matches; the profile's `fellowshipGroupId` is
/// an internal id and is never shown in its place.
String? memberGroupName(MemberProfile member, List<MinistryGroup> groups) {
  for (final group in groups) {
    if (group.id == member.fellowshipGroupId) {
      return group.name;
    }
  }
  for (final group in groups) {
    if (group.isMember) {
      return group.name;
    }
  }
  return null;
}

/// The group line Mine and the profile both show for [member]: the group's
/// name, "no group" for a member without one, or null when it cannot be told:
/// [groups] (the member's groups) have not loaded or failed, or the profile
/// names a group they do not include.
String? memberGroupLabel(
  AppLocalizations l10n,
  MemberProfile member,
  List<MinistryGroup>? groups,
) {
  if (groups == null) {
    return null;
  }
  final name = memberGroupName(member, groups);
  if (name != null) {
    return name;
  }
  return member.fellowshipGroupId == null ? l10n.memberNoGroupLabel : null;
}
