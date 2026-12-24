import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_client.dart';
import '../../../core/config/app_config.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../domain/serving_assignment.dart';
import '../domain/serving_availability.dart';
import '../domain/serving_check_in.dart';
import 'api_serving_repository.dart';
import 'mock_serving_repository.dart';
import 'serving_repository_contract.dart';

export 'serving_repository_contract.dart';
export 'api_serving_repository.dart';
export 'mock_serving_repository.dart';

final servingRepositoryProvider = Provider<ServingRepository>((ref) {
  final config = ref.watch(appConfigProvider);
  if (config.useMockRemoteData) {
    return MockServingRepository();
  }
  return ApiServingRepository(apiClient: ref.watch(apiClientProvider));
});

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
/// and is null when the member's schedule no longer contains it (removed or
/// reassigned since a link or notification was made): an answer to show,
/// not an App defect.
final servingAssignmentByIdProvider = FutureProvider.autoDispose
    .family<ServingAssignment?, String>((ref, assignmentId) async {
      final schedule = await ref.watch(servingAssignmentsProvider.future);
      for (final assignment in schedule.value) {
        if (assignment.id == assignmentId) {
          return assignment;
        }
      }
      return null;
    });

final servingAvailabilityProvider = FutureProvider<List<ServingAvailability>>((
  ref,
) async {
  final session = await ref.watch(currentMemberProvider.future);
  if (session == null) {
    return const [];
  }
  return ref.watch(servingRepositoryProvider).getAvailability(session);
});

final servingCheckInsProvider = FutureProvider<List<ServingCheckIn>>((
  ref,
) async {
  final session = await ref.watch(currentMemberProvider.future);
  if (session == null) {
    return const [];
  }
  return ref.watch(servingRepositoryProvider).getCheckIns(session);
});
