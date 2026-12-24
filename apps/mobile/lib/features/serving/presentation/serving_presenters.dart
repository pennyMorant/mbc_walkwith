import '../../../l10n/app_localizations.dart';
import '../domain/serving_assignment.dart';
import '../domain/serving_availability.dart';
import '../domain/serving_check_in.dart';

String servingAssignmentStatusLabel(
  AppLocalizations l10n,
  ServingAssignmentStatus status,
) {
  return switch (status) {
    ServingAssignmentStatus.scheduled => l10n.servingStatusScheduled,
    ServingAssignmentStatus.confirmed => l10n.servingStatusConfirmed,
    ServingAssignmentStatus.declined => l10n.servingStatusDeclined,
    ServingAssignmentStatus.swapRequested => l10n.servingStatusSwapRequested,
    ServingAssignmentStatus.covered => l10n.servingStatusCovered,
    ServingAssignmentStatus.cancelled => l10n.servingStatusCancelled,
  };
}

String servingAvailabilityStatusLabel(
  AppLocalizations l10n,
  ServingAvailabilityStatus status,
) {
  return switch (status) {
    ServingAvailabilityStatus.available =>
      l10n.servingAvailabilityStatusAvailable,
    ServingAvailabilityStatus.unavailable =>
      l10n.servingAvailabilityStatusUnavailable,
    ServingAvailabilityStatus.preferred =>
      l10n.servingAvailabilityStatusPreferred,
  };
}

String servingCheckInStatusLabel(
  AppLocalizations l10n,
  ServingCheckInStatus status,
) {
  return switch (status) {
    ServingCheckInStatus.pending => l10n.servingCheckInStatusPending,
    ServingCheckInStatus.checkedIn => l10n.servingCheckInStatusCheckedIn,
    ServingCheckInStatus.missed => l10n.servingCheckInStatusMissed,
  };
}
