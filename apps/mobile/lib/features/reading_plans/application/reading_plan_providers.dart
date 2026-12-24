import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_identity.dart';
import '../data/reading_plan_repository.dart';
import '../domain/reading_plan.dart';

final publishedReadingPlansProvider = FutureProvider<List<ReadingPlan>>((
  ref,
) async {
  final identity = await readReadingPlanIdentity(ref);
  return ref.watch(readingPlanRepositoryProvider).listPublishedPlans(identity);
});

final myReadingPlanAssignmentsProvider =
    FutureProvider<List<ReadingPlanAssignment>>((ref) async {
      final identity = await readReadingPlanIdentity(ref);
      final page = await ref
          .watch(readingPlanRepositoryProvider)
          .listMyAssignments(identity);
      return page.items;
    });

final activeReadingPlanAssignmentsProvider =
    FutureProvider<List<ReadingPlanAssignment>>((ref) async {
      final identity = await readReadingPlanIdentity(ref);
      final page = await ref
          .watch(readingPlanRepositoryProvider)
          .listMyAssignments(
            identity,
            scope: ReadingPlanAssignmentScope.active,
            limit: 100,
          );
      return page.items;
    });

final readingPlanHistoryProvider = FutureProvider<ReadingPlanAssignmentPage>((
  ref,
) async {
  final identity = await readReadingPlanIdentity(ref);
  return ref
      .watch(readingPlanRepositoryProvider)
      .listMyAssignments(
        identity,
        scope: ReadingPlanAssignmentScope.history,
        limit: 20,
      );
});

final readingPlanAssignmentDetailProvider = FutureProvider.autoDispose
    .family<ReadingPlanAssignmentDetail, String>((ref, assignmentId) async {
      final repository = ref.watch(readingPlanRepositoryProvider);
      final identity = await readReadingPlanIdentity(ref);
      return repository.getAssignmentDetail(assignmentId, identity);
    });

final readingPlanDaysProvider = FutureProvider.autoDispose
    .family<List<ReadingPlanDay>, String>((ref, planId) async {
      final repository = ref.watch(readingPlanRepositoryProvider);
      final identity = await readReadingPlanIdentity(ref);
      return repository.listPlanDays(planId, identity);
    });

Future<ReadingPlanIdentity> readReadingPlanIdentity(Ref ref) async {
  final identity = await ref.watch(currentIdentityProvider.future);
  return ReadingPlanIdentity(
    session: identity.session,
    externalUserId: identity.externalUserId,
  );
}
