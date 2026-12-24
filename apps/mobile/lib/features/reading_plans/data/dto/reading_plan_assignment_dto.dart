import '../../../../core/api/wire_enum.dart';
import '../../domain/reading_plan.dart';
import 'reading_plan_json_reader.dart';

const readingPlanAssignmentStatusWire = WireEnum(
  ReadingPlanAssignmentStatus.values,
  _assignmentStatusWireName,
);

String _assignmentStatusWireName(ReadingPlanAssignmentStatus status) =>
    switch (status) {
      ReadingPlanAssignmentStatus.notStarted => 'not_started',
      ReadingPlanAssignmentStatus.active => 'active',
      ReadingPlanAssignmentStatus.completed => 'completed',
      ReadingPlanAssignmentStatus.paused => 'paused',
      ReadingPlanAssignmentStatus.abandoned => 'abandoned',
    };

/// Wire values of the `scope` query of `/me/reading-plans`.
const readingPlanAssignmentScopeWire = WireEnum(
  ReadingPlanAssignmentScope.values,
  _assignmentScopeWireName,
);

String _assignmentScopeWireName(ReadingPlanAssignmentScope scope) =>
    switch (scope) {
      ReadingPlanAssignmentScope.active => 'active',
      ReadingPlanAssignmentScope.history => 'history',
      ReadingPlanAssignmentScope.all => 'all',
    };

const readingPlanDayProgressStatusWire = WireEnum(
  ReadingPlanDayProgressStatus.values,
  _dayProgressStatusWireName,
);

String _dayProgressStatusWireName(ReadingPlanDayProgressStatus status) =>
    switch (status) {
      ReadingPlanDayProgressStatus.available => 'available',
      ReadingPlanDayProgressStatus.completed => 'completed',
      ReadingPlanDayProgressStatus.missed => 'missed',
    };

const readingPlanUserTypeWire = WireEnum(
  ReadingPlanUserType.values,
  _userTypeWireName,
);

String _userTypeWireName(ReadingPlanUserType type) => switch (type) {
  ReadingPlanUserType.member => 'member',
  ReadingPlanUserType.external => 'external',
};

const readingPlanAssignmentSourceTypeWire = WireEnum(
  ReadingPlanAssignmentSourceType.values,
  _sourceTypeWireName,
);

String _sourceTypeWireName(ReadingPlanAssignmentSourceType type) =>
    switch (type) {
      ReadingPlanAssignmentSourceType.self => 'self',
      ReadingPlanAssignmentSourceType.admin => 'admin',
      ReadingPlanAssignmentSourceType.group => 'group',
      ReadingPlanAssignmentSourceType.course => 'course',
      ReadingPlanAssignmentSourceType.discipleship => 'discipleship',
    };

class ReadingPlanDayProgressDto {
  const ReadingPlanDayProgressDto({
    required this.id,
    required this.assignmentId,
    required this.dayId,
    required this.status,
    required this.note,
    required this.completedAt,
    required this.updatedAt,
  });

  factory ReadingPlanDayProgressDto.fromJson(Map<String, Object?> json) {
    return ReadingPlanDayProgressDto(
      id: readingPlanString(json, 'id'),
      assignmentId: readingPlanString(json, 'assignmentId'),
      dayId: readingPlanString(json, 'dayId'),
      status: readingPlanDayProgressStatusWire.read(json, 'status'),
      note: readingPlanString(json, 'note', allowEmpty: true),
      completedAt: readingPlanNullableDateTime(json, 'completedAt'),
      updatedAt: readingPlanDateTime(json, 'updatedAt'),
    );
  }

  final String id;
  final String assignmentId;
  final String dayId;
  final ReadingPlanDayProgressStatus status;
  final String note;
  final DateTime? completedAt;
  final DateTime? updatedAt;

  ReadingPlanDayProgress toDomain() {
    return ReadingPlanDayProgress(
      id: id,
      assignmentId: assignmentId,
      dayId: dayId,
      status: status,
      note: note,
      completedAt: completedAt,
      updatedAt: updatedAt,
    );
  }
}

class ReadingPlanAssignmentDto {
  const ReadingPlanAssignmentDto({
    required this.id,
    required this.planId,
    required this.planTitle,
    required this.planDurationDays,
    required this.attemptNumber,
    required this.userType,
    required this.userId,
    required this.sourceType,
    required this.sourceId,
    required this.status,
    required this.startedAt,
    required this.completedAt,
    required this.endedAt,
    required this.progress,
    required this.createdAt,
    required this.updatedAt,
  });

  factory ReadingPlanAssignmentDto.fromJson(Map<String, Object?> json) {
    return ReadingPlanAssignmentDto(
      id: readingPlanString(json, 'id'),
      planId: readingPlanString(json, 'planId'),
      planTitle: readingPlanString(json, 'planTitle'),
      planDurationDays: readingPlanPositiveInt(json, 'planDurationDays'),
      attemptNumber: readingPlanPositiveInt(json, 'attemptNumber'),
      userType: readingPlanUserTypeWire.read(json, 'userType'),
      userId: readingPlanString(json, 'userId'),
      sourceType: readingPlanAssignmentSourceTypeWire.read(json, 'sourceType'),
      sourceId: readingPlanNullableString(json, 'sourceId'),
      status: readingPlanAssignmentStatusWire.read(json, 'status'),
      startedAt: readingPlanNullableDateTime(json, 'startedAt'),
      completedAt: readingPlanNullableDateTime(json, 'completedAt'),
      endedAt: readingPlanNullableDateTime(json, 'endedAt'),
      progress: readingPlanObjectList(
        json,
        'progress',
      ).map(ReadingPlanDayProgressDto.fromJson).toList(),
      createdAt: readingPlanDateTime(json, 'createdAt'),
      updatedAt: readingPlanDateTime(json, 'updatedAt'),
    );
  }

  final String id;
  final String planId;
  final String planTitle;
  final int planDurationDays;
  final int attemptNumber;
  final ReadingPlanUserType userType;
  final String userId;
  final ReadingPlanAssignmentSourceType sourceType;
  final String? sourceId;
  final ReadingPlanAssignmentStatus status;
  final DateTime? startedAt;
  final DateTime? completedAt;
  final DateTime? endedAt;
  final List<ReadingPlanDayProgressDto> progress;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  ReadingPlanAssignment toDomain() {
    return ReadingPlanAssignment(
      id: id,
      planId: planId,
      planTitle: planTitle,
      planDurationDays: planDurationDays,
      attemptNumber: attemptNumber,
      userType: userType,
      userId: userId,
      sourceType: sourceType,
      sourceId: sourceId,
      status: status,
      startedAt: startedAt,
      completedAt: completedAt,
      endedAt: endedAt,
      progress: progress.map((entry) => entry.toDomain()).toList(),
      createdAt: createdAt,
      updatedAt: updatedAt,
    );
  }
}
