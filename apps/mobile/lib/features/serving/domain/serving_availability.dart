import '../../../shared/domain/request_text_limit.dart';

export '../../../shared/domain/request_text_limit.dart';

/// `servingAvailabilityStatusSchema` in `packages/api_contracts`.
enum ServingAvailabilityStatus { available, unavailable, preferred }

class ServingAvailability {
  const ServingAvailability({
    required this.id,
    required this.startsAt,
    required this.endsAt,
    required this.status,
    required this.note,
  });

  final String id;
  final DateTime startsAt;
  final DateTime endsAt;
  final ServingAvailabilityStatus status;
  final String note;
}

class ServingAvailabilityDraft {
  const ServingAvailabilityDraft({
    required this.startsAt,
    required this.endsAt,
    required this.status,
    this.note = '',
  });

  /// `note` in `servingAvailabilityUpsertRequestSchema`
  /// (`packages/api_contracts`).
  static const noteLimit = RequestTextLimit(500);

  final DateTime startsAt;
  final DateTime endsAt;
  final ServingAvailabilityStatus status;
  final String note;
}
