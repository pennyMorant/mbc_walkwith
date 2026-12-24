import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../courses/application/course_providers.dart';
import '../../groups/application/group_providers.dart';
import '../../serving/application/serving_providers.dart';
import '../domain/member_participation.dart';

/// What the member [memberId] takes part in: the one source for every
/// participation count (Life hub, Mine) and for the group Mine and the
/// profile name. Built from the member's own lists, which group, course and
/// serving actions refresh.
///
/// Screens ask for the member they show; while someone else (or nobody yet)
/// uses the App, everything is unknown. Each list is known on its own once
/// it holds a value loaded for that member
/// ([MemberScopedValue.memberValueFor]), kept through a refresh that failed,
/// so nothing of a previous member's shows and one failing list does not
/// hide the others.
final memberParticipationProvider = Provider.autoDispose
    .family<MemberParticipation, String>((ref, memberId) {
      final account = ref.watch(localAccountKeyProvider);
      if (settledAccountKey(account) != localAccountKeyFor(memberId)) {
        return const MemberParticipation.unknown();
      }
      return MemberParticipation(
        groups: ref.watch(myMinistryGroupsProvider).memberValueFor(account),
        courses: ref.watch(myCoursesProvider).memberValueFor(account),
        servingAssignments: ref
            .watch(servingAssignmentsProvider)
            .memberValueFor(account),
      );
    });
