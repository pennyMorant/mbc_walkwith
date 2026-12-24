import '../../../../core/api/wire_enum.dart';
import '../../../../shared/data/dto/visibility_level_wire.dart';
import '../../domain/course_learning.dart';
import 'course_learning_json_reader.dart';

const courseStatusWire = WireEnum(CourseStatus.values, _courseStatusWireName);

String _courseStatusWireName(CourseStatus status) => switch (status) {
  CourseStatus.draft => 'draft',
  CourseStatus.open => 'open',
  CourseStatus.closed => 'closed',
  CourseStatus.inProgress => 'in_progress',
  CourseStatus.completed => 'completed',
  CourseStatus.archived => 'archived',
};

const courseLessonStatusWire = WireEnum(
  CourseLessonStatus.values,
  _lessonStatusWireName,
);

String _lessonStatusWireName(CourseLessonStatus status) => switch (status) {
  CourseLessonStatus.scheduled => 'scheduled',
  CourseLessonStatus.published => 'published',
  CourseLessonStatus.completed => 'completed',
};

const courseEnrollmentStatusWire = WireEnum(
  CourseEnrollmentStatus.values,
  _enrollmentStatusWireName,
);

String _enrollmentStatusWireName(CourseEnrollmentStatus status) =>
    switch (status) {
      CourseEnrollmentStatus.submitted => 'submitted',
      CourseEnrollmentStatus.enrolled => 'enrolled',
      CourseEnrollmentStatus.waitlisted => 'waitlisted',
      CourseEnrollmentStatus.cancelled => 'cancelled',
      CourseEnrollmentStatus.completed => 'completed',
    };

class CourseLessonDto {
  const CourseLessonDto({
    required this.id,
    required this.courseId,
    required this.title,
    required this.description,
    required this.startsAt,
    required this.status,
    required this.position,
  });

  factory CourseLessonDto.fromJson(Map<String, Object?> json) {
    readCourseDateTime(json, 'createdAt');
    readCourseDateTime(json, 'updatedAt');
    return CourseLessonDto(
      id: readCourseString(json, 'id', allowEmpty: false),
      courseId: readCourseString(json, 'courseId', allowEmpty: false),
      title: readCourseString(json, 'title', allowEmpty: false),
      description: readCourseString(json, 'description'),
      startsAt: readNullableCourseDateTime(json, 'startsAt'),
      status: courseLessonStatusWire.read(json, 'status'),
      position: readCourseNonNegativeInt(json, 'position'),
    );
  }

  final String id;
  final String courseId;
  final String title;
  final String description;
  final DateTime? startsAt;
  final CourseLessonStatus status;
  final int position;

  CourseLesson toDomain() {
    return CourseLesson(
      id: id,
      courseId: courseId,
      title: title,
      description: description,
      startsAt: startsAt,
      status: status,
      position: position,
    );
  }
}

class CourseLearningDto {
  const CourseLearningDto({
    required this.id,
    required this.title,
    required this.description,
    required this.teacherName,
    required this.location,
    required this.scheduleText,
    required this.visibility,
    required this.status,
    required this.capacity,
    required this.enrolledCount,
    required this.lessonCount,
    required this.myEnrollmentStatus,
    required this.myCompletedLessonCount,
    required this.lessons,
  });

  factory CourseLearningDto.fromJson(Map<String, Object?> json) {
    readCourseDateTime(json, 'createdAt');
    readCourseDateTime(json, 'updatedAt');
    final lessons = readCourseObjectList(
      json,
      'lessons',
    ).map(CourseLessonDto.fromJson).toList();
    final lessonCount = readCourseNonNegativeInt(json, 'lessonCount');
    final completedLessonCount = readCourseNonNegativeInt(
      json,
      'myCompletedLessonCount',
    );
    final capacity = readNullableCourseCapacity(json, 'capacity');
    final enrolledCount = readCourseNonNegativeInt(json, 'enrolledCount');
    final enrollmentStatus = courseEnrollmentStatusWire.readNullable(
      json,
      'myEnrollmentStatus',
    );
    if (lessonCount != lessons.length) {
      throw const FormatException('lessonCount must match lessons.');
    }
    if (completedLessonCount > lessonCount) {
      throw const FormatException(
        'myCompletedLessonCount must not exceed lessonCount.',
      );
    }
    if (capacity != null && enrolledCount > capacity) {
      throw const FormatException('enrolledCount must not exceed capacity.');
    }
    if (completedLessonCount != 0 &&
        enrollmentStatus != CourseEnrollmentStatus.enrolled &&
        enrollmentStatus != CourseEnrollmentStatus.completed) {
      throw const FormatException(
        'Only enrolled or completed enrollments can hold progress.',
      );
    }
    return CourseLearningDto(
      id: readCourseString(json, 'id', allowEmpty: false),
      title: readCourseString(json, 'title', allowEmpty: false),
      description: readCourseString(json, 'description'),
      teacherName: readCourseString(json, 'teacherName'),
      location: readCourseString(json, 'location'),
      scheduleText: readCourseString(json, 'scheduleText'),
      visibility: visibilityLevelWire.read(json, 'visibility'),
      status: courseStatusWire.read(json, 'status'),
      capacity: capacity,
      enrolledCount: enrolledCount,
      lessonCount: lessonCount,
      myEnrollmentStatus: enrollmentStatus,
      myCompletedLessonCount: completedLessonCount,
      lessons: lessons,
    );
  }

  final String id;
  final String title;
  final String description;
  final String teacherName;
  final String location;
  final String scheduleText;
  final VisibilityLevel visibility;
  final CourseStatus status;
  final int? capacity;
  final int enrolledCount;
  final int lessonCount;
  final CourseEnrollmentStatus? myEnrollmentStatus;
  final int myCompletedLessonCount;
  final List<CourseLessonDto> lessons;

  CourseLearning toDomain() {
    return CourseLearning(
      id: id,
      title: title,
      description: description,
      teacherName: teacherName,
      location: location,
      scheduleText: scheduleText,
      visibility: visibility,
      status: status,
      capacity: capacity,
      enrolledCount: enrolledCount,
      lessonCount: lessonCount,
      myEnrollmentStatus: myEnrollmentStatus,
      myCompletedLessonCount: myCompletedLessonCount,
      lessons: lessons.map((lesson) => lesson.toDomain()).toList(),
    );
  }
}
