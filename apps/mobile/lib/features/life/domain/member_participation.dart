import '../../courses/domain/course_learning.dart';
import '../../groups/domain/ministry_group.dart';
import '../../serving/domain/serving_assignment.dart';

/// What the signed-in member takes part in, read from the member's own lists
/// (`/me/groups`, `/me/courses`, `/me/serving-assignments`), never from a
/// public catalog page or the profile's `fellowshipGroupId` projection. The
/// Life hub and Mine show the same counts from this one rule; which group
/// Mine names is `memberGroupLabel`'s rule, shared with the profile page.
///
/// Each list is known on its own: a list that has not loaded, failed, or is
/// not yet the member's is null, and screens show it as unknown, never as
/// "none" or zero. One unknown list does not hide the others.
class MemberParticipation {
  MemberParticipation({
    required Iterable<MinistryGroup>? groups,
    required Iterable<CourseLearning>? courses,
    required Iterable<ServingAssignment>? servingAssignments,
  }) : groups = _counted(groups, countsGroup),
       courses = _counted(courses, countsCourse),
       servingAssignments = _counted(servingAssignments, countsServing);

  /// Nothing known yet, for example while the member's session settles.
  const MemberParticipation.unknown()
    : groups = null,
      courses = null,
      servingAssignments = null;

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

  final List<MinistryGroup>? groups;
  final List<CourseLearning>? courses;
  final List<ServingAssignment>? servingAssignments;

  int? get groupCount => groups?.length;
  int? get courseCount => courses?.length;
  int? get servingCount => servingAssignments?.length;

  /// Assignments still waiting for the member's answer.
  int? get servingAwaitingResponseCount =>
      servingAssignments?.where((a) => a.isAwaitingResponse).length;
}

List<T>? _counted<T>(Iterable<T>? items, bool Function(T item) counts) =>
    items == null ? null : List.unmodifiable(items.where(counts));
