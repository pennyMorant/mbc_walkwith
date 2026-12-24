/// `groupMaterialTypeSchema` in `packages/api_contracts`.
enum GroupMaterialType { readingPlan, sermonDiscussionGuide, course, manual }

/// `groupTaskStatusSchema` in `packages/api_contracts`.
enum GroupTaskStatus { assigned, inProgress, completed, needsFollowUp }

class GroupMaterialAssignment {
  const GroupMaterialAssignment({
    required this.id,
    required this.groupId,
    required this.materialType,
    required this.materialId,
    required this.title,
    required this.status,
    required this.dueAt,
  });

  final String id;
  final String groupId;
  final GroupMaterialType materialType;
  final String materialId;
  final String title;
  final GroupTaskStatus status;
  final DateTime? dueAt;
}
