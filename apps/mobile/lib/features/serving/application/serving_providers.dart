import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/member_scoped_value.dart';
import '../data/serving_repository.dart';
import '../domain/serving_assignment.dart';
import '../domain/serving_availability.dart';
import '../domain/serving_check_in.dart';

/// The member's serving schedule; none for a guest.
final servingAssignmentsProvider =
    FutureProvider<MemberScoped<List<ServingAssignment>>>((ref) {
      final repository = ref.watch(servingRepositoryProvider);
      return loadForCurrentMember(
        ref,
        (session) async =>
            session == null ? const [] : repository.getAssignments(session),
      );
    });

/// One assignment from [servingAssignmentsProvider]; there is no detail
/// endpoint. It fails with the list, so screens retry by reloading the list,
/// and holds null when the member's schedule no longer contains it (removed or
/// reassigned since a link or notification was made): an answer to show,
/// not an App defect.
final servingAssignmentByIdProvider = FutureProvider.autoDispose
    .family<MemberScoped<ServingAssignment?>, String>((
      ref,
      assignmentId,
    ) async {
      final schedule = await ref.watch(servingAssignmentsProvider.future);
      for (final assignment in schedule.value) {
        if (assignment.id == assignmentId) {
          return MemberScoped(schedule.accountKey, assignment);
        }
      }
      return MemberScoped(schedule.accountKey, null);
    });

/// The member's availability; none for a guest.
final servingAvailabilityProvider =
    FutureProvider<MemberScoped<List<ServingAvailability>>>((ref) {
      final repository = ref.watch(servingRepositoryProvider);
      return loadForCurrentMember(
        ref,
        (session) async =>
            session == null ? const [] : repository.getAvailability(session),
      );
    });

/// The member's serving check-ins; none for a guest.
final servingCheckInsProvider =
    FutureProvider<MemberScoped<List<ServingCheckIn>>>((ref) {
      final repository = ref.watch(servingRepositoryProvider);
      return loadForCurrentMember(
        ref,
        (session) async =>
            session == null ? const [] : repository.getCheckIns(session),
      );
    });
