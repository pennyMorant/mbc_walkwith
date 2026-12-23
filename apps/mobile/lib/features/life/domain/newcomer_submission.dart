/// `newcomerStatusSchema` in `packages/api_contracts`: where the church is
/// in following up with a newcomer.
enum NewcomerStatus {
  /// Wire value `new`, a reserved word in Dart.
  newProfile,
  assigned,
  contacted,
  visited,
  invitedToGroup,
  invitedToCourse,
  inDiscipleship,
  convertedToMember,
  paused,
  closed,
}

class NewcomerSubmission {
  const NewcomerSubmission({
    required this.id,
    required this.displayName,
    required this.status,
    required this.createdAt,
  });

  final String id;
  final String displayName;
  final NewcomerStatus status;
  final DateTime createdAt;
}
