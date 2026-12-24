import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_member.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../courses/data/course_repository.dart';
import '../../groups/data/group_repository.dart';
import '../../serving/data/serving_repository.dart';
import '../domain/member_participation.dart';

/// What the member [memberId] takes part in: the one source for every
/// participation count (Life hub, Mine) and for the group Mine and the
/// profile name. Built from the member's own lists, which group, course and
/// serving actions refresh.
///
/// Screens ask for the member they show. Each list stays unknown until it is
/// known to be that member's ([MemberScopedAsyncValue.memberValue]) and is
/// known on its own, so after one member signs out and another signs in
/// nothing of the previous member's shows, and one failing list does not
/// hide the others.
final memberParticipationProvider = Provider.autoDispose
    .family<MemberParticipation, String>((ref, memberId) {
      final session = ref.watch(currentMemberProvider);
      if (session.isLoading || session.memberValue?.member.id != memberId) {
        return const MemberParticipation.unknown();
      }
      return MemberParticipation(
        groups: ref.watch(myMinistryGroupsProvider).memberValue,
        courses: ref.watch(myCoursesProvider).memberValue,
        servingAssignments: ref.watch(servingAssignmentsProvider).memberValue,
      );
    });
