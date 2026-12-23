import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/course_repository.dart';
import '../data/group_repository.dart';
import '../data/serving_repository.dart';
import '../domain/course_learning.dart';
import '../domain/member_participation.dart';
import '../domain/ministry_group.dart';
import '../domain/serving_assignment.dart';

/// The signed-in member's groups, courses and serving, the one source for
/// every participation count (Life hub, Mine). Built from the member's own
/// lists, which group, course and serving actions refresh; empty for a guest.
final memberParticipationProvider = FutureProvider<MemberParticipation>((
  ref,
) async {
  final lists = await Future.wait<List<Object>>([
    ref.watch(myMinistryGroupsProvider.future),
    ref.watch(myCoursesProvider.future),
    ref.watch(servingAssignmentsProvider.future),
  ]);
  return MemberParticipation(
    groups: lists[0].cast<MinistryGroup>(),
    courses: lists[1].cast<CourseLearning>(),
    servingAssignments: lists[2].cast<ServingAssignment>(),
  );
});
