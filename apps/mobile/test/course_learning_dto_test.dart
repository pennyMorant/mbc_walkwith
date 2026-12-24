import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/courses/data/dto/course_learning_dto.dart';
import 'package:mbc_walkwith/features/courses/domain/course_learning.dart';

import 'wire_enum_checks.dart';

void main() {
  test('maps every course, lesson and enrollment status in the contract', () {
    const courseStatuses = {
      'draft': CourseStatus.draft,
      'open': CourseStatus.open,
      'closed': CourseStatus.closed,
      'in_progress': CourseStatus.inProgress,
      'completed': CourseStatus.completed,
      'archived': CourseStatus.archived,
    };
    const lessonStatuses = {
      'scheduled': CourseLessonStatus.scheduled,
      'published': CourseLessonStatus.published,
      'completed': CourseLessonStatus.completed,
    };
    const enrollmentStatuses = {
      'submitted': CourseEnrollmentStatus.submitted,
      'enrolled': CourseEnrollmentStatus.enrolled,
      'waitlisted': CourseEnrollmentStatus.waitlisted,
      'cancelled': CourseEnrollmentStatus.cancelled,
      'completed': CourseEnrollmentStatus.completed,
    };
    expectWireContract(courseStatusWire, courseStatuses);
    expectWireContract(courseLessonStatusWire, lessonStatuses);
    expectWireContract(courseEnrollmentStatusWire, enrollmentStatuses);

    for (final entry in courseStatuses.entries) {
      expect(_course({'status': entry.key}).status, entry.value);
    }
    for (final entry in lessonStatuses.entries) {
      final course = _course({
        'lessons': [
          {..._lessonJson, 'status': entry.key},
        ],
      });
      expect(course.lessons.single.status, entry.value);
    }
    for (final entry in enrollmentStatuses.entries) {
      final course = _course({'myEnrollmentStatus': entry.key});
      expect(course.myEnrollmentStatus, entry.value);
    }
    expect(_course({'myEnrollmentStatus': null}).myEnrollmentStatus, isNull);
    expect(
      _course({'visibility': 'private'}).visibility,
      VisibilityLevel.private,
    );
  });

  test('rejects statuses and visibility outside the contract', () {
    expectRejectsInvalidWireValues((value) => _course({'status': value}));
    expectRejectsInvalidWireValues((value) => _course({'visibility': value}));
    expectRejectsInvalidWireValues(
      (value) => _course({'myEnrollmentStatus': value}),
      nullable: true,
    );
    expectRejectsInvalidWireValues(
      (value) => _course({
        'lessons': [
          {..._lessonJson, 'status': value},
        ],
      }),
    );
  });

  test('enrollment getters follow the course and enrollment status', () {
    final expected =
        <CourseEnrollmentStatus?, ({bool enrolled, bool learning})>{
          null: (enrolled: false, learning: false),
          CourseEnrollmentStatus.submitted: (enrolled: false, learning: false),
          CourseEnrollmentStatus.enrolled: (enrolled: true, learning: true),
          CourseEnrollmentStatus.waitlisted: (enrolled: false, learning: false),
          CourseEnrollmentStatus.cancelled: (enrolled: false, learning: false),
          CourseEnrollmentStatus.completed: (enrolled: true, learning: false),
        };
    expect(
      expected.keys.nonNulls,
      unorderedEquals(CourseEnrollmentStatus.values),
    );
    for (final entry in expected.entries) {
      final course = _courseWith(CourseStatus.open, entry.key);
      expect(
        (enrolled: course.isEnrolled, learning: course.isLearning),
        entry.value,
        reason: '${entry.key}',
      );
      expect(
        course.isEnrollmentCancelled,
        entry.key == CourseEnrollmentStatus.cancelled,
        reason: '${entry.key}',
      );
    }

    const enrollableCourses = {CourseStatus.open, CourseStatus.inProgress};
    const enrollableStatuses = {null, CourseEnrollmentStatus.cancelled};
    for (final status in CourseStatus.values) {
      for (final enrollment in expected.keys) {
        expect(
          _courseWith(status, enrollment).canEnroll,
          enrollableCourses.contains(status) &&
              enrollableStatuses.contains(enrollment),
          reason: '${status.name} with $enrollment',
        );
      }
    }
  });
}

CourseLearning _course(Map<String, Object?> overrides) {
  return CourseLearningDto.fromJson({..._courseJson, ...overrides}).toDomain();
}

CourseLearning _courseWith(
  CourseStatus status,
  CourseEnrollmentStatus? enrollment,
) {
  return _course({
    'status': courseStatusWire.wireName(status),
    'myEnrollmentStatus': enrollment == null
        ? null
        : courseEnrollmentStatusWire.wireName(enrollment),
  });
}

const _lessonJson = <String, Object?>{
  'id': 'lesson-1',
  'courseId': 'course-1',
  'title': 'Gospel and Grace',
  'description': '',
  'startsAt': null,
  'status': 'published',
  'position': 0,
  'createdAt': '2026-07-01T12:00:00.000Z',
  'updatedAt': '2026-07-02T12:00:00.000Z',
};

const _courseJson = <String, Object?>{
  'id': 'course-1',
  'title': 'Foundations',
  'description': '',
  'teacherName': 'Synthetic Teacher',
  'location': '',
  'scheduleText': '',
  'visibility': 'public',
  'status': 'open',
  'capacity': null,
  'enrolledCount': 0,
  'lessonCount': 1,
  'myEnrollmentStatus': null,
  'myCompletedLessonCount': 0,
  'createdAt': '2026-07-01T12:00:00.000Z',
  'updatedAt': '2026-07-02T12:00:00.000Z',
  'lessons': [_lessonJson],
};
