import '../../../shared/domain/visibility_level.dart';

export '../../../shared/domain/visibility_level.dart';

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

  // Registration rules mirror `LifeEventRegistrationService`
  // (`backend/src/modules/life/life_event_registration.service.ts`). The
  // backend stays the authority: these only choose which controls the App
  // shows, and a request it still refuses shows its error.

  /// The backend takes member registrations, changes and cancellations only
  /// for a published `public` or `members` post with registration enabled.
  bool get takesMemberRegistrations =>
      registrationEnabled &&
      status == LifePostStatus.published &&
      (visibility == VisibilityLevel.public ||
          visibility == VisibilityLevel.members);

  /// Registration closes when its deadline is reached (`deadline <= now`):
  /// registering and changing a registration stop, cancelling does not. The
  /// App can only compare with the device clock.
  bool registrationClosedAt(DateTime now) {
    final deadline = registrationDeadline;
    return deadline != null && !now.isBefore(deadline);
  }

  /// The largest party size the backend accepts for this member's next
  /// registration or change: at most the post's maximum and the capacity the
  /// other registrations leave. 0 when not one more person fits, or when there
  /// is no [registrationSummary] and so the spots are unknown.
  int get registrationPartySizeLimit {
    final summary = registrationSummary;
    if (summary == null) {
      return 0;
    }
    final capacityLeft = summary.capacityLeftForMe;
    if (capacityLeft == null) {
      return registrationMaxPartySize;
    }
    return capacityLeft.clamp(0, registrationMaxPartySize).toInt();
  }

  /// Whether the backend accepts [partySize] for this member's next
  /// registration or change.
  bool registrationAcceptsPartySize(int partySize) =>
      partySize >= 1 && partySize <= registrationPartySizeLimit;

  /// The party size the registration form starts with: 1 for a new
  /// registration, the member's party for a change. Null when the member's
  /// party is more than the backend now accepts (the event filled past its
  /// capacity, or its maximum was lowered): the member must choose a smaller
  /// party themselves, and the form never sends one they did not choose.
  int? get registrationFormPartySize {
    final party = _myActiveParty;
    if (party == null) {
      return 1;
    }
    return registrationAcceptsPartySize(party) ? party : null;
  }

  /// The party size the form keeps when the post changes: the member's
  /// [choice] while the backend accepts it, otherwise the form's starting
  /// party again ([registrationFormPartySize]). A choice is never cut down.
  int? registrationFormPartySizeKeeping(int? choice) =>
      choice != null && registrationAcceptsPartySize(choice)
      ? choice
      : registrationFormPartySize;

  /// The member's active party is more than the backend now accepts, so
  /// they must choose a party size before saving a change.
  bool get registrationPartyOverLimit {
    final party = _myActiveParty;
    return party != null && !registrationAcceptsPartySize(party);
  }

  int? get _myActiveParty {
    final summary = registrationSummary;
    return summary != null && summary.isRegistered ? summary.myPartySize : null;
  }

  /// No active registration yet (none, cancelled or absent), registration
  /// open and at least one spot left.
  bool canRegisterAt(DateTime now) {
    final summary = registrationSummary;
    return summary != null &&
        !summary.isRegistered &&
        takesMemberRegistrations &&
        !registrationClosedAt(now) &&
        registrationPartySizeLimit >= 1;
  }

  /// Only a `confirmed` registration can be changed by the member, and only
  /// while registration is open.
  bool canUpdateRegistrationAt(DateTime now) {
    final summary = registrationSummary;
    return summary != null &&
        summary.isConfirmed &&
        takesMemberRegistrations &&
        !registrationClosedAt(now) &&
        registrationPartySizeLimit >= 1;
  }

  /// Only a `confirmed` registration can be cancelled, also after the
  /// deadline, when the post allows cancelling. A checked-in one cannot.
  bool get canCancelRegistration {
    final summary = registrationSummary;
    return summary != null &&
        summary.isConfirmed &&
        takesMemberRegistrations &&
        registrationAllowCancellation;
  }

  /// Onsite check-in is for a `confirmed` registration; a checked-in one is
  /// done.
  bool get canCheckInRegistration => registrationSummary?.isConfirmed ?? false;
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

  /// An active registration: it holds spots and blocks registering again.
  bool get isRegistered =>
      myRegistrationStatus == EventRegistrationStatus.confirmed ||
      myRegistrationStatus == EventRegistrationStatus.checkedIn;
  bool get isCheckedIn =>
      myRegistrationStatus == EventRegistrationStatus.checkedIn;

  /// The only status a member may change or cancel themselves.
  bool get isConfirmed =>
      myRegistrationStatus == EventRegistrationStatus.confirmed;

  /// Spots the other registrations leave for this member, or null without a
  /// capacity. The backend checks
  /// `registeredCount - myPartySize + partySize <= capacity`, where
  /// [registeredCount] already includes this member's active party.
  int? get capacityLeftForMe {
    final total = capacity;
    if (total == null) {
      return null;
    }
    final mine = isRegistered ? myPartySize ?? 0 : 0;
    return total - registeredCount + mine;
  }
}
