import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/courses/data/course_repository.dart';
import 'package:mbc_walkwith/features/courses/domain/course_learning.dart';
import 'package:mbc_walkwith/features/courses/presentation/course_detail_page.dart';
import 'package:mbc_walkwith/features/groups/data/group_repository.dart';
import 'package:mbc_walkwith/features/groups/domain/ministry_group.dart';
import 'package:mbc_walkwith/features/groups/presentation/group_detail_page.dart';
import 'package:mbc_walkwith/features/serving/data/serving_repository.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_assignment.dart';
import 'package:mbc_walkwith/features/serving/presentation/serving_assignment_detail_page.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';

/// The load error a course, group or serving screen shows names no screen,
/// so its copy fits each of them.
void main() {
  final screens = [
    ('a course', const CourseDetailPage(courseId: 'course-1')),
    ('a group', const GroupDetailPage(groupId: 'group-1')),
    (
      'a serving assignment',
      const ServingAssignmentDetailPage(assignmentId: 'assignment-1'),
    ),
  ];

  for (final (name, page) in screens) {
    testWidgets('$name that failed to load says so in copy for any '
        'screen, with a retry', (tester) async {
      await tester.pumpWidget(
        lifeTestApp(
          overrides: [
            memberSessionOverride(lifeTestMember),
            courseRepositoryProvider.overrideWithValue(_OfflineCourses()),
            groupRepositoryProvider.overrideWithValue(_OfflineGroups()),
            servingRepositoryProvider.overrideWithValue(_OfflineServing()),
          ],
          home: page,
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('This content could not be loaded'), findsOneWidget);
      expect(find.text('Please try again in a moment.'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);
    });
  }
}

const _offline = ApiError(
  message: 'No connection.',
  code: ApiError.networkRequestFailedCode,
);

class _OfflineCourses extends FakeCourseRepository {
  @override
  Future<CourseLearning> getCourse(
    String courseId,
    MemberSession? session,
  ) async => throw _offline;
}

class _OfflineGroups extends FakeGroupRepository {
  @override
  Future<MinistryGroup> getGroup(
    String groupId,
    MemberSession? session,
  ) async => throw _offline;
}

class _OfflineServing extends FakeServingRepository {
  @override
  Future<List<ServingAssignment>> getAssignments(MemberSession session) async =>
      throw _offline;
}
