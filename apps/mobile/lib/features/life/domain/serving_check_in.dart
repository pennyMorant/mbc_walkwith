/// `servingCheckInStatusSchema` in `packages/api_contracts`.
enum ServingCheckInStatus { pending, checkedIn, missed }

class ServingCheckIn {
  const ServingCheckIn({
    required this.id,
    required this.assignmentId,
    required this.status,
    required this.checkedInAt,
    required this.note,
  });

  final String id;
  final String assignmentId;
  final ServingCheckInStatus status;
  final DateTime? checkedInAt;
  final String note;

  bool get isCheckedIn => status == ServingCheckInStatus.checkedIn;
  bool get canMemberCheckIn => status == ServingCheckInStatus.pending;
}
