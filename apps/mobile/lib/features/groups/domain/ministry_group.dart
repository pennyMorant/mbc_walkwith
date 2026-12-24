import '../../../shared/domain/visibility_level.dart';

export '../../../shared/domain/visibility_level.dart';

/// `ministryGroupStatusSchema` in `packages/api_contracts`.
enum MinistryGroupStatus { draft, active, paused, archived }

/// `groupApplicationStatusSchema` in `packages/api_contracts`.
enum GroupApplicationStatus { submitted, approved, declined, withdrawn }

/// `groupMembershipStatusSchema` in `packages/api_contracts`.
enum GroupMembershipStatus { active, inactive, leader }

class MinistryGroup {
  const MinistryGroup({
    required this.id,
    required this.name,
    required this.description,
    required this.meetingTime,
    required this.location,
    required this.leaderName,
    required this.visibility,
    required this.status,
    required this.capacity,
    required this.memberCount,
    required this.myApplicationId,
    required this.myApplicationStatus,
    required this.myMembershipStatus,
  });

  final String id;
  final String name;
  final String description;
  final String meetingTime;
  final String location;
  final String leaderName;
  final VisibilityLevel visibility;
  final MinistryGroupStatus status;
  final int? capacity;
  final int memberCount;
  final String? myApplicationId;
  final GroupApplicationStatus? myApplicationStatus;
  final GroupMembershipStatus? myMembershipStatus;

  bool get isMember =>
      myMembershipStatus == GroupMembershipStatus.active ||
      myMembershipStatus == GroupMembershipStatus.leader;
  bool get hasSubmittedApplication =>
      myApplicationStatus == GroupApplicationStatus.submitted;
  bool get isFull => capacity != null && memberCount >= capacity!;
  bool get canApply => !isMember && !hasSubmittedApplication && !isFull;
}
