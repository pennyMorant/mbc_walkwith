import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../member_auth/data/member_session_repository.dart';
import '../data/course_repository.dart';

final courseActionsProvider = Provider<CourseActions>(
  (ref) => CourseActions(ref),
);

/// Course enrollment shared by the Life course list and the course detail
/// page.
class CourseActions {
  const CourseActions(this._ref);

  final Ref _ref;

  Future<void> enroll(String courseId, MemberSession session) async {
    await _ref.read(courseRepositoryProvider).enroll(courseId, session);
    _ref.invalidate(coursesProvider);
    _ref.invalidate(courseByIdProvider(courseId));
    _ref.invalidate(myCoursesProvider);
  }
}
