import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/date_period.dart';
import '../../../shared/utils/session_retry.dart';
import '../../../shared/widgets/app_refresh_indicator.dart';
import '../../../shared/widgets/life_member_sign_in_card.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../../groups/application/group_providers.dart';
import '../../groups/domain/ministry_group.dart';
import '../../groups/presentation/widgets/ministry_group_section.dart';
import '../application/life_post_providers.dart';
import '../domain/life_post_classification.dart';
import '../domain/life_post_list_request.dart';
import 'widgets/life_post_feed_sliver.dart';
import 'widgets/life_subpage_filter_bar.dart';

enum _LifeGroupsFilter { all, mine, open }

class LifeGroupsPage extends ConsumerStatefulWidget {
  const LifeGroupsPage({super.key});

  @override
  ConsumerState<LifeGroupsPage> createState() => _LifeGroupsPageState();
}

class _LifeGroupsPageState extends ConsumerState<LifeGroupsPage> {
  _LifeGroupsFilter _filter = _LifeGroupsFilter.all;

  LifePostListRequest get _monthRequest {
    final period = DatePeriod.current(DatePeriodMode.month);
    return LifePostListRequest(
      limit: 80,
      loadAll: true,
      from: period.queryFrom,
      to: period.queryTo,
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final monthRequest = _monthRequest;
    // Only chooses guest or member controls; group actions resolve the
    // member. A restoring session is neither guest nor member.
    final member = ref.watch(currentMemberProvider);
    final isSignedIn = member.value != null;
    final isGuest = member.hasValue && !isSignedIn;
    // Groups and posts as this member's (or this guest's): kept through a
    // refresh that fails, never a previous member's while they load again.
    final account = ref.watch(localAccountKeyProvider);
    final groupsAsync = ref
        .watch(ministryGroupsProvider)
        .memberStateFor(account);
    final groupPostsAsync = ref
        .watch(lifePostListProvider(monthRequest))
        .memberStateFor(account)
        .whenData((posts) => posts.where(lifePostIsGroupLike).toList());
    final loadedGroups = groupsAsync.value;
    final allGroups = loadedGroups ?? const <MinistryGroup>[];
    final activeFilter = !isSignedIn && _filter == _LifeGroupsFilter.mine
        ? _LifeGroupsFilter.all
        : _filter;
    final filteredGroupsAsync = groupsAsync.whenData(
      (groups) => _applyFilter(groups, activeFilter),
    );
    final hasLoadedGroups = loadedGroups != null;
    final myCount = allGroups
        .where((g) => g.isMember || g.hasSubmittedApplication)
        .length;
    final openCount = allGroups.where((g) => g.canApply).length;

    return Scaffold(
      appBar: SecondaryAppBar(
        title: l10n.lifeTabGroups,
        onBack: () => _goBack(context),
      ),
      body: AppRefreshIndicator(
        onRefresh: () async {
          final restore = restoreSessionForRefresh(ref);
          if (restore != null) {
            return restore;
          }
          await Future.wait([
            ref.refresh(ministryGroupsProvider.future),
            ref.refresh(lifePostListProvider(monthRequest).future),
          ]);
        },
        showsContent: groupsAsync.hasValue || groupPostsAsync.hasValue,
        child: CustomScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [
            const SliverToBoxAdapter(child: SizedBox(height: 4)),
            SliverToBoxAdapter(
              child: LifeSubpageFilterBar<_LifeGroupsFilter>(
                selected: activeFilter,
                onSelected: (value) => setState(() => _filter = value),
                options: [
                  LifeSubpageFilterOption(
                    value: _LifeGroupsFilter.all,
                    label: l10n.lifeFilterAll,
                    count: hasLoadedGroups ? allGroups.length : null,
                  ),
                  if (isSignedIn)
                    LifeSubpageFilterOption(
                      value: _LifeGroupsFilter.mine,
                      label: l10n.groupMyGroupsTitle,
                      count: hasLoadedGroups ? myCount : null,
                    ),
                  LifeSubpageFilterOption(
                    value: _LifeGroupsFilter.open,
                    label: l10n.lifeGroupsFilterOpen,
                    count: hasLoadedGroups ? openCount : null,
                  ),
                ],
              ),
            ),
            LifePostFeedSliver(
              postsAsync: groupPostsAsync,
              onRetry: () => retryAfterSessionError(
                ref,
                lifePostListProvider(monthRequest),
              ),
              emptyBody: '',
              showEmpty: false,
              compactBody: true,
              showRegistrationDetails: true,
              showUnreadBadge: isSignedIn,
            ),
            if (isGuest)
              SliverToBoxAdapter(
                child: LifeMemberSignInCard(
                  onSignIn: () => context.goNamed(AppRouteNames.mine),
                ),
              ),
            SliverToBoxAdapter(
              child: MinistryGroupSection(
                groupsAsync: filteredGroupsAsync,
                signedIn: isSignedIn,
              ),
            ),
            const SliverToBoxAdapter(child: SizedBox(height: 28)),
          ],
        ),
      ),
    );
  }

  List<MinistryGroup> _applyFilter(
    List<MinistryGroup> groups,
    _LifeGroupsFilter filter,
  ) {
    return switch (filter) {
      _LifeGroupsFilter.all => groups,
      _LifeGroupsFilter.mine =>
        groups.where((g) => g.isMember || g.hasSubmittedApplication).toList(),
      _LifeGroupsFilter.open => groups.where((g) => g.canApply).toList(),
    };
  }

  void _goBack(BuildContext context) {
    if (context.canPop()) {
      context.pop();
      return;
    }
    context.goNamed(AppRouteNames.life);
  }
}
