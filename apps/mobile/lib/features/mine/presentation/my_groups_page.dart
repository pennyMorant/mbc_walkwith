import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/widgets/app_loading_state.dart';
import '../../../shared/widgets/app_refresh_indicator.dart';
import '../../../shared/widgets/church_life_load_error_view.dart';
import '../../../shared/widgets/md3_expressive.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../../../shared/widgets/session_restore_error_view.dart';
import '../../groups/application/group_providers.dart';
import '../../groups/domain/ministry_group.dart';
import '../../groups/presentation/widgets/ministry_group_card.dart';

class MyGroupsPage extends ConsumerWidget {
  const MyGroupsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    // Only chooses the guest or member view.
    final memberAsync = ref.watch(currentMemberProvider);

    return Scaffold(
      appBar: SecondaryAppBar(
        title: l10n.groupMyGroupsTitle,
        onBack: () => _goBack(context),
      ),
      body: memberAsync.when(
        loading: () => const AppLoadingState(),
        error: (error, stackTrace) => const SessionRestoreErrorView(),
        data: (member) => member == null
            ? _GuestGroupsView(
                onSignIn: () =>
                    context.pushNamed(AppRouteNames.memberLoginEmail),
              )
            : _MyGroupsList(
                groupsAsync: ref
                    .watch(myMinistryGroupsProvider)
                    .memberStateFor(ref.watch(localAccountKeyProvider)),
              ),
      ),
    );
  }

  void _goBack(BuildContext context) {
    if (context.canPop()) {
      context.pop();
      return;
    }
    context.goNamed(AppRouteNames.mine);
  }
}

class _MyGroupsList extends ConsumerWidget {
  const _MyGroupsList({required this.groupsAsync});

  final AsyncValue<List<MinistryGroup>> groupsAsync;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    return groupsAsync.when(
      loading: () => const AppLoadingState(),
      error: (error, stackTrace) => ChurchLifeLoadErrorView(
        onRetry: () => ref.invalidate(myMinistryGroupsProvider),
      ),
      data: (groups) => AppRefreshIndicator(
        showsContent: true,
        onRefresh: () => ref.refresh(myMinistryGroupsProvider.future),
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
          children: [
            if (groups.isEmpty)
              Md3ExpressiveEmptyCard(
                icon: Icons.groups_outlined,
                title: l10n.groupMyGroupsTitle,
                body: l10n.groupMyGroupsEmptyBody,
                actionLabel: l10n.lifeTabGroups,
                badgeShape: Md3ExpressiveBadgeShape.pill,
                onAction: () => context.pushNamed(AppRouteNames.lifeGroups),
              )
            else
              for (final group in groups) ...[
                MinistryGroupCard(
                  group: group,
                  isSubmitting: false,
                  onApply: null,
                  onOpen: () => context.pushNamed(
                    AppRouteNames.groupDetail,
                    pathParameters: {'groupId': group.id},
                  ),
                ),
                const SizedBox(height: 8),
              ],
          ],
        ),
      ),
    );
  }
}

class _GuestGroupsView extends StatelessWidget {
  const _GuestGroupsView({required this.onSignIn});

  final VoidCallback onSignIn;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
      children: [
        Md3ExpressiveEmptyCard(
          icon: Icons.groups_outlined,
          title: l10n.groupMyGroupsTitle,
          body: l10n.groupSignInToViewMineBody,
          actionLabel: l10n.memberSignInAction,
          actionIcon: Icons.login_rounded,
          badgeShape: Md3ExpressiveBadgeShape.pill,
          onAction: onSignIn,
        ),
      ],
    );
  }
}
