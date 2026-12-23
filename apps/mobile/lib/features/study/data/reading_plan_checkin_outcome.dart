import '../../../core/api/api_error.dart';
import '../domain/reading_plan.dart';
import 'dto/reading_plan_assignment_dto.dart';
import 'reading_plan_checkin_queue.dart';

/// What one [ReadingPlanCheckinQueue.flush] did with an account's check-ins.
class ReadingPlanCheckinFlushResult {
  const ReadingPlanCheckinFlushResult({
    this.sentCount = 0,
    this.rejected = const <PendingReadingPlanCheckin>[],
  });

  /// Check-ins the server has now: accepted by this flush, or found already
  /// recorded ([isReadingPlanCheckinAlreadyRecorded]).
  final int sentCount;

  /// Check-ins the server rejected for good. They have left the queue, so
  /// their days show the server's state again.
  final List<PendingReadingPlanCheckin> rejected;
}

/// Whether the server already has a check-in that marks a day completed,
/// although it refused this send: the assignment is completed, and a
/// completed assignment has every day completed.
///
/// This is how the server answers a repeat send of a plan's final day,
/// because recording the final day completes the assignment and closes its
/// progress (`409 reading_plan_progress_closed`, whose evidence names the
/// assignment status). A repeat comes from a response lost after the server
/// saved the day, or from a send that overlapped another. A paused or
/// abandoned assignment, or a plan that is no longer published, is still a
/// rejection ([isFinalReadingPlanCheckinRejection]).
bool isReadingPlanCheckinAlreadyRecorded(
  Object error,
  ReadingPlanDayProgressStatus status,
) {
  return status == ReadingPlanDayProgressStatus.completed &&
      error is ApiError &&
      error.hasCode(const {'reading_plan_progress_closed'}) &&
      error.evidence['assignmentStatus'] ==
          readingPlanAssignmentStatusWire.wireName(
            ReadingPlanAssignmentStatus.completed,
          );
}

/// Whether the server rejected a reading plan check-in for good, so sending
/// it again cannot succeed: the assignment, plan or day is gone (not found),
/// the request is invalid, this identity may not use the plan, or the plan or
/// assignment no longer takes progress (state conflict: paused, completed,
/// abandoned or archived). Check [isReadingPlanCheckinAlreadyRecorded] first:
/// a completed assignment already has a completed day.
///
/// Everything else may pass on a later attempt and keeps the check-in queued:
/// no response, 408, 429, 5xx, errors the server marks retryable, an expired
/// sign-in, a request that reached the server without an identity, and
/// errors that are not an [ApiError].
bool isFinalReadingPlanCheckinRejection(Object error) {
  if (error is! ApiError) {
    return false;
  }
  final statusCode = error.statusCode;
  if (statusCode == null ||
      statusCode == 408 ||
      statusCode == 429 ||
      statusCode >= 500 ||
      (error.retryable ?? false) ||
      error.isAuthenticationRequired ||
      error.hasCode(const {'reading_plan_user_required'})) {
    return false;
  }
  return error.isNotFound ||
      error.isValidationFailure ||
      error.isPermissionDenied ||
      error.isStateConflict;
}
