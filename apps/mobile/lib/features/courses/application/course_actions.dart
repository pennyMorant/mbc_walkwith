import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_member.dart';
import '../data/course_repository.dart';
import 'course_providers.dart';

final courseActionsProvider = Provider<CourseActions>(
  (ref) => CourseActions(ref),
);

/// Course enrollment shared by the Life course list and the course detail
/// page.
class CourseActions {
  const CourseActions(this._ref);

  final Ref _ref;

  /// Enrolls the member signed in when it runs, after session restore.
  /// Throws [MemberSignInRequired] for a guest, with nothing sent.
  Future<void> enroll(String courseId) async {
    final session = await requireCurrentMember(_ref);
    await _ref.read(courseRepositoryProvider).enroll(courseId, session);
    _ref.invalidate(coursesProvider);
    _ref.invalidate(courseByIdProvider(courseId));
    _ref.invalidate(myCoursesProvider);
  }
}
