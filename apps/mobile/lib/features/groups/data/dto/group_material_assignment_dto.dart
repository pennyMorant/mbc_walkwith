import '../../../../core/api/wire_enum.dart';
import '../../domain/group_material_assignment.dart';

const groupMaterialTypeWire = WireEnum(
  GroupMaterialType.values,
  _materialTypeWireName,
);

String _materialTypeWireName(GroupMaterialType type) => switch (type) {
  GroupMaterialType.readingPlan => 'reading_plan',
  GroupMaterialType.sermonDiscussionGuide => 'sermon_discussion_guide',
  GroupMaterialType.course => 'course',
  GroupMaterialType.manual => 'manual',
};

const groupTaskStatusWire = WireEnum(
  GroupTaskStatus.values,
  _taskStatusWireName,
);

String _taskStatusWireName(GroupTaskStatus status) => switch (status) {
  GroupTaskStatus.assigned => 'assigned',
  GroupTaskStatus.inProgress => 'in_progress',
  GroupTaskStatus.completed => 'completed',
  GroupTaskStatus.needsFollowUp => 'needs_follow_up',
};

class GroupMaterialAssignmentDto {
  const GroupMaterialAssignmentDto({
    required this.id,
    required this.groupId,
    required this.materialType,
    required this.materialId,
    required this.title,
    required this.status,
    required this.dueAt,
  });

  factory GroupMaterialAssignmentDto.fromJson(Map<String, Object?> json) {
    String value(String key) {
      final result = json[key];
      if (result is! String || result.trim().isEmpty) {
        throw FormatException('$key must be a non-empty string.');
      }
      return result;
    }

    final dueValue = json['dueAt'];
    final dueAt = dueValue == null ? null : DateTime.tryParse('$dueValue');
    if (dueValue != null && dueAt == null) {
      throw const FormatException('dueAt must be an ISO date-time or null.');
    }
    return GroupMaterialAssignmentDto(
      id: value('id'),
      groupId: value('groupId'),
      materialType: groupMaterialTypeWire.read(json, 'materialType'),
      materialId: value('materialId'),
      title: value('title'),
      status: groupTaskStatusWire.read(json, 'status'),
      dueAt: dueAt,
    );
  }

  final String id;
  final String groupId;
  final GroupMaterialType materialType;
  final String materialId;
  final String title;
  final GroupTaskStatus status;
  final DateTime? dueAt;

  GroupMaterialAssignment toDomain() => GroupMaterialAssignment(
    id: id,
    groupId: groupId,
    materialType: materialType,
    materialId: materialId,
    title: title,
    status: status,
    dueAt: dueAt,
  );
}

List<GroupMaterialAssignment> readGroupMaterialAssignments(
  Map<String, Object?> response,
) {
  final data = response['data'];
  final items = data is Map<String, Object?> ? data['items'] : null;
  if (items is! List<Object?> ||
      items.any((item) => item is! Map<String, Object?>)) {
    throw const FormatException('Group material items must be objects.');
  }
  return items
      .cast<Map<String, Object?>>()
      .map(GroupMaterialAssignmentDto.fromJson)
      .map((item) => item.toDomain())
      .toList(growable: false);
}
