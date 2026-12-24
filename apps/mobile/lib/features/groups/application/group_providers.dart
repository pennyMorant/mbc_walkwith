import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_member.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../data/group_repository.dart';
import '../domain/group_material_assignment.dart';
import '../domain/ministry_group.dart';

/// The group catalog with the member's own status in each group.
final ministryGroupsProvider =
    FutureProvider<MemberScoped<List<MinistryGroup>>>((ref) {
      final repository = ref.watch(groupRepositoryProvider);
      return loadForCurrentMember(ref, repository.getGroups);
    });

final ministryGroupByIdProvider = FutureProvider.autoDispose
    .family<MinistryGroup, String>((ref, groupId) async {
      final repository = ref.watch(groupRepositoryProvider);
      final session = await ref.watch(currentMemberProvider.future);
      return repository.getGroup(groupId, session);
    });

/// The groups the member belongs to; none for a guest.
final myMinistryGroupsProvider =
    FutureProvider<MemberScoped<List<MinistryGroup>>>((ref) {
      final repository = ref.watch(groupRepositoryProvider);
      return loadForCurrentMember(
        ref,
        (session) async =>
            session == null ? const [] : repository.getMyGroups(session),
      );
    });

final groupMaterialAssignmentsProvider = FutureProvider.autoDispose
    .family<List<GroupMaterialAssignment>, String>((ref, groupId) async {
      final repository = ref.watch(groupRepositoryProvider);
      final session = await ref.watch(currentMemberProvider.future);
      if (session == null) return const [];
      return repository.getMaterialAssignments(groupId, session);
    });
