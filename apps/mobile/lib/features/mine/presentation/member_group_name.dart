import '../../../core/identity/member_session_repository.dart';
import '../../life/domain/ministry_group.dart';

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
