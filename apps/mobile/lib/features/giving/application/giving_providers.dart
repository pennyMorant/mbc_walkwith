import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_member.dart';
import '../data/giving_repository.dart';
import '../domain/giving_record.dart';

final memberGivingOverviewProvider = FutureProvider<GivingOverview?>((
  ref,
) async {
  final repository = ref.watch(givingRepositoryProvider);
  final session = await ref.watch(currentMemberProvider.future);
  if (session == null) {
    return null;
  }
  return repository.fetchMemberOverview(session);
});

/// Funds the signed-in member can give to. The route is member-only, so a
/// guest gets none without a request; the giving page shows guests a sign-in
/// card instead of checkout.
///
/// It follows [currentMemberProvider], so it waits for session restore and
/// refetches only when the member or token changes, not on profile edits.
/// It is dropped once no checkout card shows it, so it takes the repository
/// before it waits: a provider dropped mid-load cannot use `ref` afterwards.
final activeGivingFundsProvider = FutureProvider.autoDispose<List<GivingFund>>((
  ref,
) async {
  final repository = ref.watch(givingRepositoryProvider);
  final session = await ref.watch(currentMemberProvider.future);
  if (session == null) {
    return const [];
  }
  return repository.fetchActiveFunds(session);
});
