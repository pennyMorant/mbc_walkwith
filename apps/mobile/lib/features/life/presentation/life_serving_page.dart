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
import '../../serving/application/serving_providers.dart';
import '../../serving/domain/serving_assignment.dart';
import '../../serving/presentation/widgets/serving_assignment_section.dart';
import '../application/life_post_providers.dart';
import '../domain/life_post_classification.dart';
import '../domain/life_post_list_request.dart';
import 'widgets/life_post_feed_sliver.dart';
import 'widgets/life_subpage_filter_bar.dart';

enum _LifeServingFilter { all, pending, confirmed }

class LifeServingPage extends ConsumerStatefulWidget {
  const LifeServingPage({super.key});

  @override
  ConsumerState<LifeServingPage> createState() => _LifeServingPageState();
}

class _LifeServingPageState extends ConsumerState<LifeServingPage> {
  _LifeServingFilter _filter = _LifeServingFilter.all;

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
    // Only chooses guest or member controls; serving actions resolve the
    // member. A restoring session is neither guest nor member.
    final member = ref.watch(currentMemberProvider);
    final isSignedIn = member.value != null;
    final isGuest = member.hasValue && !isSignedIn;
    // The schedule and posts as this member's: kept through a refresh that
    // fails, never a previous member's while they load again.
    final account = ref.watch(localAccountKeyProvider);
    final servingAsync = isSignedIn
        ? ref.watch(servingAssignmentsProvider).memberStateFor(account)
        : const AsyncData<List<ServingAssignment>>([]);
    final servingPostsAsync = ref
        .watch(lifePostListProvider(monthRequest))
        .memberStateFor(account)
        .whenData((posts) => posts.where(lifePostIsServingLike).toList());
    final loadedAssignments = servingAsync.value;
    final assignments = loadedAssignments ?? const <ServingAssignment>[];
    final pendingCount = assignments.where((a) => a.isAwaitingResponse).length;
    final confirmedCount = assignments.where((a) => a.isConfirmed).length;
    final filteredServingAsync = servingAsync.whenData(
      (items) => _applyFilter(items, _filter),
    );

    return Scaffold(
      appBar: SecondaryAppBar(
        title: l10n.lifeTabServing,
        onBack: () => _goBack(context),
        actions: [
          if (isSignedIn)
            IconButton(
              tooltip: l10n.servingAvailabilityTab,
              onPressed: () => context.pushNamed(AppRouteNames.myServing),
              icon: const Icon(Icons.event_available_outlined),
            ),
        ],
      ),
      body: AppRefreshIndicator(
        onRefresh: () async {
          final restore = restoreSessionForRefresh(ref);
          if (restore != null) {
            return restore;
          }
          final futures = <Future<Object?>>[
            ref.refresh(lifePostListProvider(monthRequest).future),
          ];
          if (isSignedIn) {
            futures.add(ref.refresh(servingAssignmentsProvider.future));
          }
          await Future.wait(futures);
        },
        // A guest's schedule is a placeholder, not loaded content.
        showsContent:
            servingPostsAsync.hasValue || (isSignedIn && servingAsync.hasValue),
        child: CustomScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [
            const SliverToBoxAdapter(child: SizedBox(height: 4)),
            if (isSignedIn && loadedAssignments != null) ...[
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(20, 4, 20, 12),
                  child: _ServingSummaryStrip(
                    pendingCount: pendingCount,
                    confirmedCount: confirmedCount,
                    onTapPending: () =>
                        setState(() => _filter = _LifeServingFilter.pending),
                    onTapConfirmed: () =>
                        setState(() => _filter = _LifeServingFilter.confirmed),
                  ),
                ),
              ),
              SliverToBoxAdapter(
                child: LifeSubpageFilterBar<_LifeServingFilter>(
                  selected: _filter,
                  onSelected: (value) => setState(() => _filter = value),
                  options: [
                    LifeSubpageFilterOption(
                      value: _LifeServingFilter.all,
                      label: l10n.lifeFilterAll,
                      count: assignments.length,
                    ),
                    LifeSubpageFilterOption(
                      value: _LifeServingFilter.pending,
                      label: l10n.lifeServingSummaryPending,
                      count: pendingCount,
                    ),
                    LifeSubpageFilterOption(
                      value: _LifeServingFilter.confirmed,
                      label: l10n.lifeServingSummaryConfirmed,
                      count: confirmedCount,
                    ),
                  ],
                ),
              ),
            ],
            LifePostFeedSliver(
              postsAsync: servingPostsAsync,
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
              )
            else if (isSignedIn)
              SliverToBoxAdapter(
                child: ServingAssignmentSection(
                  assignmentsAsync: filteredServingAsync,
                  onOpen: (assignment) => context.pushNamed(
                    AppRouteNames.servingDetail,
                    pathParameters: {'assignmentId': assignment.id},
                  ),
                ),
              ),
            const SliverToBoxAdapter(child: SizedBox(height: 28)),
          ],
        ),
      ),
    );
  }

  List<ServingAssignment> _applyFilter(
    List<ServingAssignment> items,
    _LifeServingFilter filter,
  ) {
    return switch (filter) {
      _LifeServingFilter.all => items,
      _LifeServingFilter.pending =>
        items.where((a) => a.isAwaitingResponse).toList(),
      _LifeServingFilter.confirmed =>
        items.where((a) => a.isConfirmed).toList(),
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

class _ServingSummaryStrip extends StatelessWidget {
  const _ServingSummaryStrip({
    required this.pendingCount,
    required this.confirmedCount,
    required this.onTapPending,
    required this.onTapConfirmed,
  });

  final int pendingCount;
  final int confirmedCount;
  final VoidCallback onTapPending;
  final VoidCallback onTapConfirmed;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;

    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(
            child: _SummaryMetricCard(
              count: pendingCount,
              label: l10n.lifeServingSummaryPending,
              icon: Icons.pending_actions_outlined,
              backgroundColor: colorScheme.tertiaryContainer,
              foregroundColor: colorScheme.onTertiaryContainer,
              onTap: onTapPending,
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: _SummaryMetricCard(
              count: confirmedCount,
              label: l10n.lifeServingSummaryConfirmed,
              icon: Icons.check_circle_outline,
              backgroundColor: colorScheme.secondaryContainer,
              foregroundColor: colorScheme.onSecondaryContainer,
              onTap: onTapConfirmed,
            ),
          ),
        ],
      ),
    );
  }
}

class _SummaryMetricCard extends StatelessWidget {
  const _SummaryMetricCard({
    required this.count,
    required this.label,
    required this.icon,
    required this.backgroundColor,
    required this.foregroundColor,
    required this.onTap,
  });

  final int count;
  final String label;
  final IconData icon;
  final Color backgroundColor;
  final Color foregroundColor;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      color: backgroundColor,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(icon, size: 18, color: foregroundColor),
                  const SizedBox(width: 6),
                  Expanded(
                    child: Text(
                      label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.labelMedium?.copyWith(
                        color: foregroundColor,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                '$count',
                style: theme.textTheme.headlineMedium?.copyWith(
                  color: foregroundColor,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
