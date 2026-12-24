import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/courses/application/course_providers.dart';
import 'package:mbc_walkwith/features/courses/domain/course_learning.dart';
import 'package:mbc_walkwith/features/life/application/life_post_providers.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/presentation/life_courses_page.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';

void main() {
  testWidgets('the courses page keeps the public catalog visible to a guest', (
    tester,
  ) async {
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          memberSessionOverride(null),
          coursesProvider.overrideWith(
            (ref) => loadedForCurrentMember(ref, [_publicCourse]),
          ),
          lifePostListProvider.overrideWith(
            (ref, request) => loadedForCurrentMember(ref, const <LifePost>[]),
          ),
        ],
        home: const LifeCoursesPage(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Optional sign in'), findsOneWidget);
    expect(find.text('Public Foundations'), findsOneWidget);
    final enrollButton = tester.widget<FilledButton>(
      find.widgetWithText(FilledButton, 'Enroll'),
    );
    expect(enrollButton.onPressed, isNull);
  });
}

const _publicCourse = CourseLearning(
  id: 'public-foundations',
  title: 'Public Foundations',
  description: 'An introduction to Christian faith.',
  teacherName: 'Pastor Lee',
  location: 'Room 201',
  scheduleText: 'Sundays 10 AM',
  visibility: VisibilityLevel.public,
  status: CourseStatus.open,
  capacity: 20,
  enrolledCount: 1,
  lessonCount: 1,
  myEnrollmentStatus: null,
  myCompletedLessonCount: 0,
  lessons: [
    CourseLesson(
      id: 'lesson-1',
      courseId: 'public-foundations',
      title: 'Gospel and Grace',
      description: 'The heart of the Christian faith.',
      startsAt: null,
      status: CourseLessonStatus.published,
      position: 0,
    ),
  ],
);
