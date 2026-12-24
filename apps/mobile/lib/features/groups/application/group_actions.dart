import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_member.dart';
import '../data/group_repository.dart';
import '../domain/ministry_group.dart';
import 'group_providers.dart';

final groupActionsProvider = Provider<GroupActions>((ref) => GroupActions(ref));

/// Member applications to ministry groups. Both the Life group list and the
/// group detail page go through here, so they refresh the same projections.
///
/// Each action resolves the signed-in member when it runs (after session
/// restore; [MemberSignInRequired] for a guest, with nothing sent).
class GroupActions {
  const GroupActions(this._ref);

  final Ref _ref;

  Future<void> apply(MinistryGroup group) async {
    final session = await requireCurrentMember(_ref);
    await _ref.read(groupRepositoryProvider).applyToGroup(group.id, session);
    _refresh(group.id);
  }

  Future<void> withdraw(MinistryGroup group) async {
    final session = await requireCurrentMember(_ref);
    await _ref
        .read(groupRepositoryProvider)
        .withdrawApplication(group, session);
    _refresh(group.id);
  }

  void _refresh(String groupId) {
    _ref.invalidate(ministryGroupsProvider);
    _ref.invalidate(ministryGroupByIdProvider(groupId));
    _ref.invalidate(myMinistryGroupsProvider);
  }
}
