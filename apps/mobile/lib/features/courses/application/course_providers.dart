import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_member.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../data/course_repository.dart';
import '../domain/course_learning.dart';

/// The course catalog with the member's own enrollment in each course.
final coursesProvider = FutureProvider<MemberScoped<List<CourseLearning>>>((
  ref,
) {
  final repository = ref.watch(courseRepositoryProvider);
  return loadForCurrentMember(ref, repository.getCourses);
});

final courseByIdProvider = FutureProvider.autoDispose
    .family<CourseLearning, String>((ref, courseId) async {
      final repository = ref.watch(courseRepositoryProvider);
      final session = await ref.watch(currentMemberProvider.future);
      return repository.getCourse(courseId, session);
    });

/// The courses the member takes; none for a guest.
final myCoursesProvider = FutureProvider<MemberScoped<List<CourseLearning>>>((
  ref,
) {
  final repository = ref.watch(courseRepositoryProvider);
  return loadForCurrentMember(
    ref,
    (session) async =>
        session == null ? const [] : repository.getMyCourses(session),
  );
});
