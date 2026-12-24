import '../../../shared/domain/request_text_limit.dart';

export '../../../shared/domain/request_text_limit.dart';

/// `title` and `body` in `careRequestCreateRequestSchema`
/// (`packages/api_contracts`).
const careRequestTitleLimit = RequestTextLimit(180);
const careRequestBodyLimit = RequestTextLimit(3000);

/// `careRequestStatusSchema` in `packages/api_contracts`.
enum CareRequestStatus { submitted, assigned, inProgress, resolved, archived }

/// `carePrivacyLevelSchema` in `packages/api_contracts`: who on the church
/// staff may read the request.
enum CarePrivacyLevel { pastoralOnly, assignedTeam, adminRestricted }

class CareRequest {
  const CareRequest({
    required this.id,
    required this.userId,
    required this.memberDisplayName,
    required this.memberEmail,
    required this.title,
    required this.body,
    required this.status,
    required this.privacyLevel,
    required this.assigneeName,
    required this.nextFollowUpAt,
    required this.createdAt,
    required this.updatedAt,
  });

  final String id;
  final String userId;
  final String memberDisplayName;
  final String memberEmail;
  final String title;
  final String body;
  final CareRequestStatus status;
  final CarePrivacyLevel privacyLevel;
  final String assigneeName;
  final DateTime? nextFollowUpAt;
  final DateTime createdAt;
  final DateTime updatedAt;

  /// Still waiting for or receiving pastoral care.
  bool get isActive =>
      status == CareRequestStatus.submitted ||
      status == CareRequestStatus.assigned ||
      status == CareRequestStatus.inProgress;
}
