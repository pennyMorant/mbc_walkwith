import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_error.dart';
import '../../../core/identity/current_member.dart';
import '../data/serving_repository.dart';
import '../domain/serving_availability.dart';

final servingActionsProvider = Provider<ServingActions>(
  (ref) => ServingActions(ref),
);

/// Whether [error] is the backend refusing a response or check-in because
/// the assignment is no longer what the member saw: removed
/// (`serving_assignment_not_found`), given to someone else
/// (`serving_permission_denied`), cancelled or covered
/// (`serving_assignment_conflict`), or no longer open to check-in
/// (`serving_check_in_invalid`). The codes that ask for it say
/// `nextAction: refresh`; any not-found or permission refusal is the same
/// outcome (`docs/sdk/ministry.md`).
bool servingAssignmentChanged(Object error) {
  return error is ApiError &&
      (error.nextAction == 'refresh' ||
          error.isNotFound ||
          error.isPermissionDenied);
}

/// Member responses to serving assignments and availability.
///
/// Each action resolves the signed-in member when it runs (after session
/// restore; [MemberSignInRequired] for a guest, with nothing sent). A
/// response or check-in the backend refuses because the assignment changed
/// ([servingAssignmentChanged]) reloads the schedule and check-ins, so the
/// screens show the backend's state, and the refusal is rethrown. An
/// availability note longer than the backend accepts throws
/// [RequestTextTooLong] and sends nothing.
class ServingActions {
  const ServingActions(this._ref);

  final Ref _ref;

  ServingRepository get _repository => _ref.read(servingRepositoryProvider);

  Future<void> confirm(String assignmentId) async {
    final session = await requireCurrentMember(_ref);
    await _refreshWhenChanged(() => _repository.confirm(assignmentId, session));
    _ref.invalidate(servingAssignmentsProvider);
  }

  Future<void> requestLeave(String assignmentId) async {
    final session = await requireCurrentMember(_ref);
    await _refreshWhenChanged(
      () => _repository.requestLeave(assignmentId, session),
    );
    _ref.invalidate(servingAssignmentsProvider);
  }

  Future<void> checkIn(String assignmentId) async {
    final session = await requireCurrentMember(_ref);
    await _refreshWhenChanged(() => _repository.checkIn(assignmentId, session));
    _ref.invalidate(servingCheckInsProvider);
  }

  Future<void> addAvailability(ServingAvailabilityDraft draft) async {
    ServingAvailabilityDraft.noteLimit.check(draft.note);
    final session = await requireCurrentMember(_ref);
    await _repository.createAvailability(draft, session);
    _ref.invalidate(servingAvailabilityProvider);
  }

  Future<void> _refreshWhenChanged(Future<Object?> Function() request) async {
    try {
      await request();
    } on ApiError catch (error) {
      if (servingAssignmentChanged(error)) {
        _ref.invalidate(servingAssignmentsProvider);
        _ref.invalidate(servingCheckInsProvider);
      }
      rethrow;
    }
  }
}
