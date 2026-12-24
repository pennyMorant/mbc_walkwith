import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/courses/application/course_providers.dart';
import 'package:mbc_walkwith/features/courses/domain/course_learning.dart';
import 'package:mbc_walkwith/features/courses/presentation/course_detail_page.dart';
import 'package:mbc_walkwith/features/mine/presentation/my_courses_page.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/shared/widgets/app_loading_state.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'member_session_test_support.dart';

void main() {
  testWidgets('course detail shows public content and lesson summaries', (
    tester,
  ) async {
    await tester.pumpWidget(
      _localizedApp(
        overrides: [
          memberSessionOverride(null),
          courseByIdProvider.overrideWith((ref, courseId) async {
            expect(courseId, _publicCourse.id);
            return loadedForCurrentMember(ref, _publicCourse);
          }),
        ],
        child: const CourseDetailPage(courseId: 'course-1'),
      ),
    );

    await tester.pumpAndSettle();

    expect(find.text('Foundations'), findsOneWidget);
    expect(find.text('Course lessons'), findsOneWidget);
    expect(find.text('1. Gospel and Grace'), findsOneWidget);
    expect(find.text(_signInToEnroll), findsOneWidget);
  });

  testWidgets('course detail waits for the session to restore', (tester) async {
    final restore = Completer<MemberSession?>();
    await tester.pumpWidget(
      _localizedApp(
        overrides: [
          memberSessionProvider.overrideWith(
            () => ControlledMemberSessionNotifier(restore.future),
          ),
          courseByIdProvider.overrideWith((ref, courseId) async {
            return loadedForCurrentMember(ref, _publicCourse);
          }),
        ],
        child: const CourseDetailPage(courseId: 'course-1'),
      ),
    );
    await tester.pump();

    expect(find.byType(AppLoadingState), findsOneWidget);
    expect(find.text(_signInToEnroll), findsNothing);

    restore.complete(null);
    await tester.pumpAndSettle();

    expect(find.text(_signInToEnroll), findsOneWidget);
    expect(_enrollButton(tester).onPressed, isNotNull);
  });

  testWidgets('my courses renders canonical member enrollment history', (
    tester,
  ) async {
    await tester.pumpWidget(
      _localizedApp(
        overrides: [
          memberSessionOverride(_memberSession),
          myCoursesProvider.overrideWith(
            (ref) => loadedForCurrentMember(ref, const [_enrolledCourse]),
          ),
        ],
        child: const MyCoursesPage(),
      ),
    );

    await tester.pumpAndSettle();

    expect(find.text('My courses'), findsOneWidget);
    expect(find.text('Foundations'), findsOneWidget);
    expect(find.text('1/1 lessons completed'), findsOneWidget);
  });

  testWidgets('my courses asks a guest to sign in', (tester) async {
    await tester.pumpWidget(
      _localizedApp(
        overrides: [memberSessionOverride(null)],
        child: const MyCoursesPage(),
      ),
    );

    await tester.pumpAndSettle();

    expect(
      find.text('Sign in to view your current and completed courses.'),
      findsOneWidget,
    );
    expect(find.text('Sign in'), findsOneWidget);
  });
}

const _signInToEnroll =
    'Sign in to enroll and keep your course progress across devices.';

FilledButton _enrollButton(WidgetTester tester) {
  return tester.widget<FilledButton>(
    find.widgetWithText(FilledButton, 'Enroll'),
  );
}

Widget _localizedApp({
  required Widget child,
  required List<Override> overrides,
}) {
  return ProviderScope(
    overrides: overrides,
    child: MaterialApp(
      locale: const Locale('en'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      theme: AppTheme.build(null, Brightness.light),
      home: child,
    ),
  );
}

const _publicCourse = CourseLearning(
  id: 'course-1',
  title: 'Foundations',
  description: 'A class for new believers.',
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
  lessons: _lessons,
);

const _enrolledCourse = CourseLearning(
  id: 'course-1',
  title: 'Foundations',
  description: 'A class for new believers.',
  teacherName: 'Pastor Lee',
  location: 'Room 201',
  scheduleText: 'Sundays 10 AM',
  visibility: VisibilityLevel.public,
  status: CourseStatus.open,
  capacity: 20,
  enrolledCount: 1,
  lessonCount: 1,
  myEnrollmentStatus: CourseEnrollmentStatus.enrolled,
  myCompletedLessonCount: 1,
  lessons: _lessons,
);

const _lessons = [
  CourseLesson(
    id: 'lesson-1',
    courseId: 'course-1',
    title: 'Gospel and Grace',
    description: 'The heart of the Christian faith.',
    startsAt: null,
    status: CourseLessonStatus.published,
    position: 0,
  ),
];

const _memberSession = MemberSession(
  accessToken: 'member-token',
  member: MemberProfile(
    id: 'member-1',
    email: 'member@example.com',
    displayName: 'Member',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);
