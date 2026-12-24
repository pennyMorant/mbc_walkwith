import '../../../shared/domain/request_text_limit.dart';

export '../../../shared/domain/request_text_limit.dart';

/// `title`, `body` and `submitterName` in `prayerRequestCreateRequestSchema`
/// (`packages/api_contracts`).
const prayerRequestTitleLimit = RequestTextLimit(200);
const prayerRequestBodyLimit = RequestTextLimit(5000);
const prayerSubmitterNameLimit = RequestTextLimit(120);

/// `prayerVisibilitySchema` in `packages/api_contracts`.
enum PrayerVisibility { private, public, group, members }

/// `prayerStatusSchema` in `packages/api_contracts`.
enum PrayerStatus { pending, approved, hidden, archived }

class PrayerRequest {
  const PrayerRequest({
    required this.id,
    required this.title,
    required this.body,
    required this.visibility,
    required this.groupId,
    required this.status,
    required this.submitterName,
    required this.createdAt,
    required this.updatedAt,
  });

  final String id;
  final String title;
  final String body;
  final PrayerVisibility visibility;
  final String? groupId;
  final PrayerStatus status;
  final String submitterName;
  final DateTime createdAt;
  final DateTime updatedAt;
}
