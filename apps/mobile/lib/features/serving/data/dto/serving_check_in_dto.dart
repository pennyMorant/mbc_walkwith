import '../../../../core/api/wire_enum.dart';
import '../../domain/serving_check_in.dart';
import 'serving_json_reader.dart';

const servingCheckInStatusWire = WireEnum(
  ServingCheckInStatus.values,
  _checkInStatusWireName,
);

String _checkInStatusWireName(ServingCheckInStatus status) => switch (status) {
  ServingCheckInStatus.pending => 'pending',
  ServingCheckInStatus.checkedIn => 'checked_in',
  ServingCheckInStatus.missed => 'missed',
};

class ServingCheckInDto {
  const ServingCheckInDto({
    required this.id,
    required this.assignmentId,
    required this.status,
    required this.checkedInAt,
    required this.note,
  });

  factory ServingCheckInDto.fromJson(Map<String, Object?> json) {
    readServingString(json, 'userId', allowEmpty: false);
    readServingDateTime(json, 'createdAt');
    readServingDateTime(json, 'updatedAt');
    final status = servingCheckInStatusWire.read(json, 'status');
    final checkedInAt = readNullableServingDateTime(json, 'checkedInAt');
    if ((status == ServingCheckInStatus.checkedIn) != (checkedInAt != null)) {
      throw const FormatException(
        'checkedInAt must only be present for checked_in status.',
      );
    }
    return ServingCheckInDto(
      id: readServingString(json, 'id', allowEmpty: false),
      assignmentId: readServingString(json, 'assignmentId', allowEmpty: false),
      status: status,
      checkedInAt: checkedInAt,
      note: readServingString(json, 'note'),
    );
  }

  final String id;
  final String assignmentId;
  final ServingCheckInStatus status;
  final DateTime? checkedInAt;
  final String note;

  ServingCheckIn toDomain() {
    return ServingCheckIn(
      id: id,
      assignmentId: assignmentId,
      status: status,
      checkedInAt: checkedInAt,
      note: note,
    );
  }
}
