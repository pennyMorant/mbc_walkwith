import '../../../../core/api/wire_enum.dart';
import '../../domain/life_post.dart';
import 'life_post_json_reader.dart';

/// Wire values of `eventRegistrationStatusSchema` in `packages/api_contracts`.
const eventRegistrationStatusWire = WireEnum(
  EventRegistrationStatus.values,
  _registrationStatusWireName,
);

String _registrationStatusWireName(EventRegistrationStatus status) =>
    switch (status) {
      EventRegistrationStatus.confirmed => 'confirmed',
      EventRegistrationStatus.cancelled => 'cancelled',
      EventRegistrationStatus.checkedIn => 'checked_in',
      EventRegistrationStatus.absent => 'absent',
    };

/// Wire values of `eventRegistrationCheckInMethodSchema` in
/// `packages/api_contracts`.
const eventCheckInMethodWire = WireEnum(
  EventCheckInMethod.values,
  _checkInMethodWireName,
);

String _checkInMethodWireName(EventCheckInMethod method) => switch (method) {
  EventCheckInMethod.memberSelf => 'member_self',
  EventCheckInMethod.onsiteQr => 'onsite_qr',
  EventCheckInMethod.adminManual => 'admin_manual',
};

class EventRegistrationSummaryDto {
  const EventRegistrationSummaryDto({
    required this.enabled,
    this.capacity,
    required this.registeredCount,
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
  final String? myCheckedInAt;
  final EventCheckInMethod? myCheckInMethod;

  factory EventRegistrationSummaryDto.fromJson(Map<String, Object?> json) {
    final capacity = readNullableLifePostInt(json, 'capacity', minimum: 1);
    final registeredCount = readLifePostInt(
      json,
      'registeredCount',
      minimum: 0,
    );
    final remainingCount = readNullableLifePostInt(
      json,
      'remainingCount',
      minimum: 0,
    );
    final registrationStatus = eventRegistrationStatusWire.readNullable(
      json,
      'myRegistrationStatus',
    );
    final partySize = readNullableLifePostInt(
      json,
      'myPartySize',
      minimum: 1,
      maximum: 20,
    );
    final note = readNullableLifePostString(json, 'myNote');
    final checkedInAt = readNullableLifePostIsoDateTime(json, 'myCheckedInAt');
    final checkInMethod = eventCheckInMethodWire.readNullable(
      json,
      'myCheckInMethod',
    );
    if (capacity == null && remainingCount != null ||
        capacity != null &&
            remainingCount != (capacity - registeredCount).clamp(0, capacity)) {
      throw const FormatException(
        'Registration remaining count is inconsistent.',
      );
    }
    if (registrationStatus == null && (partySize != null || note != null) ||
        registrationStatus != null && partySize == null) {
      throw const FormatException(
        'Member registration summary is inconsistent.',
      );
    }
    final checkedIn = registrationStatus == EventRegistrationStatus.checkedIn;
    if (checkedIn && (checkedInAt == null || checkInMethod == null) ||
        !checkedIn && (checkedInAt != null || checkInMethod != null)) {
      throw const FormatException('Member check-in summary is inconsistent.');
    }
    return EventRegistrationSummaryDto(
      enabled: readLifePostBool(json, 'enabled'),
      capacity: capacity,
      registeredCount: registeredCount,
      remainingCount: remainingCount,
      myRegistrationStatus: registrationStatus,
      myPartySize: partySize,
      myNote: note,
      myCheckedInAt: checkedInAt,
      myCheckInMethod: checkInMethod,
    );
  }

  EventRegistrationSummary toDomain() {
    return EventRegistrationSummary(
      enabled: enabled,
      capacity: capacity,
      registeredCount: registeredCount,
      remainingCount: remainingCount,
      myRegistrationStatus: myRegistrationStatus,
      myPartySize: myPartySize,
      myNote: myNote,
      myCheckedInAt: _dateFromString(myCheckedInAt),
      myCheckInMethod: myCheckInMethod,
    );
  }
}

DateTime? _dateFromString(String? value) =>
    value == null ? null : DateTime.parse(value).toLocal();
