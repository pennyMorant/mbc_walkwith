import 'course_learning.dart';
import 'ministry_group.dart';
import 'serving_assignment.dart';

/// What the signed-in member takes part in, read from the member's own lists
/// (`/me/groups`, `/me/courses`, `/me/serving-assignments`), never from a
/// public catalog page or the profile's `fellowshipGroupId` projection. The
/// Life hub and Mine show the same counts from this one rule.
class MemberParticipation {
  MemberParticipation({
    required Iterable<MinistryGroup> groups,
    required Iterable<CourseLearning> courses,
    required Iterable<ServingAssignment> servingAssignments,
  }) : groups = List.unmodifiable(groups.where(countsGroup)),
       courses = List.unmodifiable(courses.where(countsCourse)),
       servingAssignments = List.unmodifiable(
         servingAssignments.where(countsServing),
       );

  /// A group counts while the member is an active member or a leader.
  static bool countsGroup(MinistryGroup group) => group.isMember;

  /// A course counts while the member's enrollment is live: submitted,
  /// enrolled, waitlisted or completed, the courses "My courses" lists.
  static bool countsCourse(CourseLearning course) =>
      course.myEnrollmentStatus != null && !course.isEnrollmentCancelled;

  /// Every serving assignment on the member's schedule that was not
  /// cancelled.
  static bool countsServing(ServingAssignment assignment) =>
      assignment.status != ServingAssignmentStatus.cancelled;

  final List<MinistryGroup> groups;
  final List<CourseLearning> courses;
  final List<ServingAssignment> servingAssignments;

  int get groupCount => groups.length;
  int get courseCount => courses.length;
  int get servingCount => servingAssignments.length;

  /// Assignments still waiting for the member's answer.
  int get servingAwaitingResponseCount =>
      servingAssignments.where((a) => a.isAwaitingResponse).length;

  /// The group shown as the member's own: the backend lists the most
  /// recently joined first.
  String? get primaryGroupName => groups.firstOrNull?.name;
}
