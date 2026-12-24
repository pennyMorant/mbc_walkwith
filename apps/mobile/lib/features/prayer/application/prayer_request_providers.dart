import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/member_scoped_value.dart';
import '../data/prayer_repository.dart';
import '../domain/prayer_request.dart';

final publicPrayerRequestsProvider = FutureProvider<List<PrayerRequest>>((ref) {
  return ref.watch(prayerRepositoryProvider).fetchPublicRequests();
});

/// The member's own prayer requests; none for a guest.
final memberPrayerRequestsProvider =
    FutureProvider<MemberScoped<List<PrayerRequest>>>((ref) {
      final repository = ref.watch(prayerRepositoryProvider);
      return loadForCurrentMember(
        ref,
        (session) async => session == null
            ? const []
            : repository.fetchMemberRequests(session),
      );
    });
