import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/member_scoped_value.dart';
import '../data/care_repository.dart';
import '../domain/care_request.dart';

/// The member's own care requests; none for a guest.
final careRequestsProvider = FutureProvider<MemberScoped<List<CareRequest>>>((
  ref,
) {
  final repository = ref.watch(careRepositoryProvider);
  return loadForCurrentMember(
    ref,
    (session) async =>
        session == null ? const [] : repository.fetchMine(session),
  );
});
