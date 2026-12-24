import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_identity.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../data/reading_plan_repository.dart';
import '../domain/reading_plan.dart';

// Plans differ by account, guests included: the lists are tagged with it, and
// screens read them through `memberStateFor`.

final publishedReadingPlansProvider =
    FutureProvider<MemberScoped<List<ReadingPlan>>>(
      (ref) => _loadForPlanIdentity(
        ref,
        (repository, identity) => repository.listPublishedPlans(identity),
      ),
    );

final myReadingPlanAssignmentsProvider =
    FutureProvider<MemberScoped<List<ReadingPlanAssignment>>>(
      (ref) => _loadForPlanIdentity(ref, (repository, identity) async {
        final page = await repository.listMyAssignments(identity);
        return page.items;
      }),
    );

final activeReadingPlanAssignmentsProvider =
    FutureProvider<MemberScoped<List<ReadingPlanAssignment>>>(
      (ref) => _loadForPlanIdentity(ref, (repository, identity) async {
        final page = await repository.listMyAssignments(
          identity,
          scope: ReadingPlanAssignmentScope.active,
          limit: 100,
        );
        return page.items;
      }),
    );

final readingPlanHistoryProvider =
    FutureProvider<MemberScoped<ReadingPlanAssignmentPage>>(
      (ref) => _loadForPlanIdentity(
        ref,
        (repository, identity) => repository.listMyAssignments(
          identity,
          scope: ReadingPlanAssignmentScope.history,
          limit: 20,
        ),
      ),
    );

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

Future<ReadingPlanIdentity> readReadingPlanIdentity(Ref ref) async =>
    _planIdentity(await ref.watch(currentIdentityProvider.future));

/// [load] for the member or guest using the App now, tagged with their
/// account.
Future<MemberScoped<T>> _loadForPlanIdentity<T>(
  Ref ref,
  Future<T> Function(
    ReadingPlanRepository repository,
    ReadingPlanIdentity identity,
  )
  load,
) async {
  final identity = await ref.watch(currentIdentityProvider.future);
  return MemberScoped(
    identity.accountKey,
    await load(
      ref.watch(readingPlanRepositoryProvider),
      _planIdentity(identity),
    ),
  );
}

ReadingPlanIdentity _planIdentity(CurrentIdentity identity) =>
    ReadingPlanIdentity(
      session: identity.session,
      externalUserId: identity.externalUserId,
    );
