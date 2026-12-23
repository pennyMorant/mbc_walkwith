import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../member_auth/data/member_session_repository.dart';
import '../data/serving_repository.dart';
import '../domain/serving_availability.dart';

final servingActionsProvider = Provider<ServingActions>(
  (ref) => ServingActions(ref),
);

/// Member responses to serving assignments and availability.
class ServingActions {
  const ServingActions(this._ref);

  final Ref _ref;

  ServingRepository get _repository => _ref.read(servingRepositoryProvider);

  Future<void> confirm(String assignmentId, MemberSession session) async {
    await _repository.confirm(assignmentId, session);
    _ref.invalidate(servingAssignmentsProvider);
  }

  Future<void> requestLeave(String assignmentId, MemberSession session) async {
    await _repository.requestLeave(assignmentId, session);
    _ref.invalidate(servingAssignmentsProvider);
  }

  Future<void> checkIn(String assignmentId, MemberSession session) async {
    await _repository.checkIn(assignmentId, session);
    _ref.invalidate(servingCheckInsProvider);
  }

  Future<void> addAvailability(
    ServingAvailabilityDraft draft,
    MemberSession session,
  ) async {
    await _repository.createAvailability(draft, session);
    _ref.invalidate(servingAvailabilityProvider);
  }
}
