/// `servingAssignmentStatusSchema` in `packages/api_contracts`.
enum ServingAssignmentStatus {
  scheduled,
  confirmed,
  declined,
  swapRequested,
  covered,
  cancelled,
}

class ServingAssignment {
  const ServingAssignment({
    required this.id,
    required this.teamName,
    required this.roleName,
    required this.title,
    required this.startsAt,
    required this.endsAt,
    required this.location,
    required this.status,
    required this.note,
    required this.responseNote,
  });

  final String id;
  final String teamName;
  final String roleName;
  final String title;
  final DateTime startsAt;
  final DateTime? endsAt;
  final String location;
  final ServingAssignmentStatus status;
  final String note;
  final String responseNote;

  /// Scheduled by a leader and still waiting for the member's response.
  bool get isAwaitingResponse => status == ServingAssignmentStatus.scheduled;
  bool get isConfirmed => status == ServingAssignmentStatus.confirmed;

  bool get canConfirm =>
      status == ServingAssignmentStatus.scheduled ||
      status == ServingAssignmentStatus.declined;
  bool get canRequestLeave =>
      status == ServingAssignmentStatus.scheduled ||
      status == ServingAssignmentStatus.confirmed;
  bool get canCheckIn =>
      status == ServingAssignmentStatus.scheduled ||
      status == ServingAssignmentStatus.confirmed;
}
