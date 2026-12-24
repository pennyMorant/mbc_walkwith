import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/app_routes.dart';
import '../../../../core/identity/member_session_repository.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/section_header.dart';
import '../../../care/domain/care_request.dart';
import '../../../courses/domain/course_learning.dart';
import '../../../groups/domain/ministry_group.dart';
import '../../../prayer/domain/prayer_request.dart';
import '../../domain/life_post.dart';
import '../../domain/member_participation.dart';
import 'life_dashboard_post_buckets.dart';
import 'life_dashboard_tab_bar.dart';
import 'life_dashboard_tab_views.dart';
import 'life_hub_subtitles.dart';
import 'life_ministry_hub_grid.dart';
import 'life_sunday_hero_state_view.dart';

class LifeDashboardView extends StatefulWidget {
  const LifeDashboardView({
    super.key,
    required this.weekPostsAsync,
    required this.monthPostsAsync,
    required this.heroPostAsync,
    required this.selectedTab,
    required this.onTabChanged,
    required this.onRetryWeekPosts,
    required this.onRetryMonthPosts,
    required this.onRetryHero,
    required this.prayerEnabled,
    required this.publicPrayerRequestsAsync,
    required this.memberPrayerRequestsAsync,
    required this.memberSession,
    required this.groupsAsync,
    required this.coursesAsync,
    required this.participation,
    required this.careRequestsAsync,
    required this.memberSessionResolved,
    this.onOpenHubDestination,
  });

  final AsyncValue<List<LifePost>> weekPostsAsync;
  final AsyncValue<List<LifePost>> monthPostsAsync;
  final AsyncValue<LifePost?> heroPostAsync;
  final LifeDashboardTab selectedTab;
  final ValueChanged<LifeDashboardTab> onTabChanged;
  final VoidCallback onRetryWeekPosts;
  final VoidCallback onRetryMonthPosts;
  final VoidCallback onRetryHero;
  final bool prayerEnabled;
  final AsyncValue<List<PrayerRequest>> publicPrayerRequestsAsync;
  final AsyncValue<List<PrayerRequest>> memberPrayerRequestsAsync;
  final MemberSession? memberSession;
  final AsyncValue<List<MinistryGroup>> groupsAsync;
  final AsyncValue<List<CourseLearning>> coursesAsync;

  /// The signed-in member's groups, courses and serving, each list unknown
  /// until it is known to be theirs; null for a guest.
  final MemberParticipation? participation;
  final AsyncValue<List<CareRequest>> careRequestsAsync;
  final bool memberSessionResolved;
  final ValueChanged<LifeHubDestination>? onOpenHubDestination;

  @override
  State<LifeDashboardView> createState() => _LifeDashboardViewState();
}

class _LifeDashboardViewState extends State<LifeDashboardView>
    with SingleTickerProviderStateMixin {
  late final TabController _tabController;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(
      length: LifeDashboardTab.values.length,
      initialIndex: widget.selectedTab.index,
      vsync: this,
    )..addListener(_handleTabChange);
  }

  @override
  void didUpdateWidget(covariant LifeDashboardView oldWidget) {
    super.didUpdateWidget(oldWidget);
    final selectedIndex = widget.selectedTab.index;
    if (_tabController.index != selectedIndex) {
      _tabController.animateTo(selectedIndex);
    }
  }

  @override
  void dispose() {
    _tabController
      ..removeListener(_handleTabChange)
      ..dispose();
    super.dispose();
  }

  void _handleTabChange() {
    final tab = LifeDashboardTab.values[_tabController.index];
    if (tab != widget.selectedTab) {
      widget.onTabChanged(tab);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final memberSession = widget.memberSession;
    final showUnreadBadges = memberSession != null;
    final buckets = LifeDashboardPostBuckets.fromFeeds(
      weekPostsAsync: widget.weekPostsAsync,
      monthPostsAsync: widget.monthPostsAsync,
      heroPostAsync: widget.heroPostAsync,
      showUnreadBadges: showUnreadBadges,
    );
    final hubSubtitles = lifeHubSubtitles(
      l10n,
      memberSession: memberSession,
      prayerEnabled: widget.prayerEnabled,
      participation: widget.participation,
      groupsAsync: widget.groupsAsync,
      coursesAsync: widget.coursesAsync,
      careRequestsAsync: widget.careRequestsAsync,
    );

    return NestedScrollView(
      physics: const AlwaysScrollableScrollPhysics(),
      headerSliverBuilder: (context, innerBoxIsScrolled) => [
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
            child: LifeSundayHeroStateView(
              postAsync: widget.heroPostAsync,
              showUnreadBadge: showUnreadBadges,
              onRetry: widget.onRetryHero,
            ),
          ),
        ),
        SliverToBoxAdapter(
          child: SectionHeader(
            title: l10n.lifeHubTitle,
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 10),
          ),
        ),
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
            child: LifeMinistryHubGrid(
              subtitles: hubSubtitles,
              unreadCounts: buckets.hubUnreadCounts,
              // A restoring session is not a guest: serving stays unlocked.
              isGuest: widget.memberSessionResolved && memberSession == null,
              onSelect: (destination) => _openHub(context, destination),
            ),
          ),
        ),
        SliverPersistentHeader(
          pinned: true,
          delegate: LifeDashboardTabBarHeader(
            textScale: MediaQuery.textScalerOf(context).scale(1),
            tabBar: LifeDashboardBentoTabBar(
              controller: _tabController,
              unreadCounts: buckets.unreadCounts,
            ),
          ),
        ),
      ],
      body: TabBarView(
        controller: _tabController,
        children: [
          LifeWeekTabView(
            postsAsync: buckets.weekCardPostsAsync,
            onRetry: widget.onRetryWeekPosts,
            showNewcomerAction:
                widget.memberSessionResolved && memberSession == null,
            showUnreadBadges: showUnreadBadges,
            onSwitchToEvents: () =>
                widget.onTabChanged(LifeDashboardTab.events),
          ),
          LifeEventsTabView(
            postsAsync: buckets.eventPostsAsync,
            onRetry: widget.onRetryMonthPosts,
            showUnreadBadges: showUnreadBadges,
            onSwitchToWeek: () => widget.onTabChanged(LifeDashboardTab.week),
          ),
        ],
      ),
    );
  }

  void _openHub(BuildContext context, LifeHubDestination destination) {
    final handler = widget.onOpenHubDestination;
    if (handler != null) {
      handler(destination);
      return;
    }
    final routeName = switch (destination) {
      LifeHubDestination.groups => AppRouteNames.lifeGroups,
      LifeHubDestination.courses => AppRouteNames.lifeCourses,
      LifeHubDestination.serving => AppRouteNames.lifeServing,
      LifeHubDestination.prayer => AppRouteNames.lifePrayer,
    };
    context.pushNamed(routeName);
  }
}
