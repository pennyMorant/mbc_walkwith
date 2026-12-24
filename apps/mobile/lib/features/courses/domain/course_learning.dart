import '../../../shared/domain/visibility_level.dart';

export '../../../shared/domain/visibility_level.dart';

/// `courseLessonStatusSchema` in `packages/api_contracts`.
enum CourseLessonStatus { scheduled, published, completed }

/// `courseStatusSchema` in `packages/api_contracts`.
enum CourseStatus { draft, open, closed, inProgress, completed, archived }

/// `courseEnrollmentStatusSchema` in `packages/api_contracts`.
enum CourseEnrollmentStatus {
  submitted,
  enrolled,
  waitlisted,
  cancelled,
  completed,
}

class CourseLesson {
  const CourseLesson({
    required this.id,
    required this.courseId,
    required this.title,
    required this.description,
    required this.startsAt,
    required this.status,
    required this.position,
  });

  final String id;
  final String courseId;
  final String title;
  final String description;
  final DateTime? startsAt;
  final CourseLessonStatus status;
  final int position;
}

class CourseLearning {
  const CourseLearning({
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
  final List<CourseLesson> lessons;

  bool get isEnrolled =>
      myEnrollmentStatus == CourseEnrollmentStatus.enrolled ||
      myEnrollmentStatus == CourseEnrollmentStatus.completed;

  bool get isEnrollmentCancelled =>
      myEnrollmentStatus == CourseEnrollmentStatus.cancelled;

  /// Enrolled and not finished yet: a course the member can continue.
  bool get isLearning => myEnrollmentStatus == CourseEnrollmentStatus.enrolled;

  bool get canEnroll =>
      (myEnrollmentStatus == null ||
          myEnrollmentStatus == CourseEnrollmentStatus.cancelled) &&
      (status == CourseStatus.open || status == CourseStatus.inProgress);
}
