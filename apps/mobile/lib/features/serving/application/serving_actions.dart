import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_member.dart';
import '../data/serving_repository.dart';
import '../domain/serving_availability.dart';

final servingActionsProvider = Provider<ServingActions>(
  (ref) => ServingActions(ref),
);

/// Member responses to serving assignments and availability.
///
/// Each action resolves the signed-in member when it runs (after session
/// restore; [MemberSignInRequired] for a guest, with nothing sent). An
/// availability note longer than the backend accepts throws
/// [RequestTextTooLong] and sends nothing.
class ServingActions {
  const ServingActions(this._ref);

  final Ref _ref;

  ServingRepository get _repository => _ref.read(servingRepositoryProvider);

  Future<void> confirm(String assignmentId) async {
    final session = await requireCurrentMember(_ref);
    await _repository.confirm(assignmentId, session);
    _ref.invalidate(servingAssignmentsProvider);
  }

  Future<void> requestLeave(String assignmentId) async {
    final session = await requireCurrentMember(_ref);
    await _repository.requestLeave(assignmentId, session);
    _ref.invalidate(servingAssignmentsProvider);
  }

  Future<void> checkIn(String assignmentId) async {
    final session = await requireCurrentMember(_ref);
    await _repository.checkIn(assignmentId, session);
    _ref.invalidate(servingCheckInsProvider);
  }

  Future<void> addAvailability(ServingAvailabilityDraft draft) async {
    ServingAvailabilityDraft.noteLimit.check(draft.note);
    final session = await requireCurrentMember(_ref);
    await _repository.createAvailability(draft, session);
    _ref.invalidate(servingAvailabilityProvider);
  }
}
