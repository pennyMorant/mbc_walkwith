import 'visibility_level.dart';

export 'visibility_level.dart';

/// The closed set of life post types in the shared contract
/// (`lifePostTypes` in `packages/shared_types`).
enum LifePostType {
  weeklyBulletin,
  sunday,
  announcement,
  event,
  fellowship,
  group,
  course,
  serving,
  prayer,
  care,
  giving;

  /// Weekly bulletins and Sunday service posts.
  bool get isBulletin =>
      this == LifePostType.weeklyBulletin || this == LifePostType.sunday;
}

/// `lifePostStatuses` in `packages/shared_types`.
enum LifePostStatus { draft, needsReview, published, archived }

/// `eventRegistrationStatusSchema` in `packages/api_contracts`.
enum EventRegistrationStatus { confirmed, cancelled, checkedIn, absent }

/// `eventRegistrationCheckInMethodSchema` in `packages/api_contracts`.
enum EventCheckInMethod { memberSelf, onsiteQr, adminManual }

class LifePost {
  const LifePost({
    required this.id,
    required this.type,
    required this.title,
    required this.body,
    required this.meta,
    required this.iconName,
    this.startsAt,
    this.endsAt,
    this.visibility = VisibilityLevel.public,
    this.status = LifePostStatus.published,
    this.imageUrl,
    this.sort = 0,
    this.ctaLabel,
    this.ctaUrl,
    this.registrationEnabled = false,
    this.registrationCapacity,
    this.registrationDeadline,
    this.registrationAllowCancellation = true,
    this.registrationMaxPartySize = 1,
    this.registrationSummary,
    this.updatedAt,
    this.isRead = false,
    this.readAt,
  });

  final String id;
  final LifePostType type;
  final String title;
  final String body;
  final String meta;
  final String iconName;
  final DateTime? startsAt;
  final DateTime? endsAt;
  final VisibilityLevel visibility;
  final LifePostStatus status;
  final String? imageUrl;
  final int sort;
  final String? ctaLabel;
  final String? ctaUrl;
  final bool registrationEnabled;
  final int? registrationCapacity;
  final DateTime? registrationDeadline;
  final bool registrationAllowCancellation;
  final int registrationMaxPartySize;
  final EventRegistrationSummary? registrationSummary;
  final DateTime? updatedAt;
  final bool isRead;
  final DateTime? readAt;
}

class EventRegistrationSummary {
  const EventRegistrationSummary({
    this.enabled = false,
    this.capacity,
    this.registeredCount = 0,
    this.remainingCount,
    this.myRegistrationStatus,
    this.myPartySize,
    this.myNote,
    this.myCheckedInAt,
    this.myCheckInMethod,
  });

  final bool enabled;
  final int? capacity;
  final int registeredCount;
  final int? remainingCount;
  final EventRegistrationStatus? myRegistrationStatus;
  final int? myPartySize;
  final String? myNote;
  final DateTime? myCheckedInAt;
  final EventCheckInMethod? myCheckInMethod;

  bool get isFull => remainingCount != null && remainingCount! <= 0;
  bool get isRegistered =>
      myRegistrationStatus == EventRegistrationStatus.confirmed ||
      myRegistrationStatus == EventRegistrationStatus.checkedIn;
  bool get isCheckedIn =>
      myRegistrationStatus == EventRegistrationStatus.checkedIn;
}
