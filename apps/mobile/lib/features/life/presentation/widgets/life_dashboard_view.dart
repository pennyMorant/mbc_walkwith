import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/app_routes.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/section_header.dart';
import '../../../member_auth/data/member_session_repository.dart';
import '../../domain/care_request.dart';
import '../../domain/course_learning.dart';
import '../../domain/life_post.dart';
import '../../domain/ministry_group.dart';
import '../../domain/prayer_request.dart';
import '../../domain/serving_assignment.dart';
import 'life_dashboard_tab_bar.dart';
import 'life_dashboard_tab_views.dart';
import 'life_ministry_hub_grid.dart';
import 'life_post_classification.dart';
import 'life_post_read_state.dart';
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
    required this.servingAsync,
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
  final AsyncValue<List<ServingAssignment>> servingAsync;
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
    final heroPost = widget.heroPostAsync.value;
    final weekPosts = widget.weekPostsAsync.value ?? const <LifePost>[];
    final weekCardPostsAsync = widget.weekPostsAsync.whenData(
      (posts) => _withoutHero(posts, heroPost),
    );
    final eventPostsAsync = _categoryPosts(
      widget.monthPostsAsync,
      heroPost: heroPost,
      matches: (post) =>
          lifePostIsEventLike(post) &&
          !lifePostIsGroupLike(post) &&
          !lifePostIsCourseLike(post) &&
          !lifePostIsServingLike(post) &&
          !lifePostIsPrayerLike(post),
    );
    final groupPosts =
        _categoryPosts(
          widget.monthPostsAsync,
          heroPost: heroPost,
          matches: lifePostIsGroupLike,
        ).value ??
        const <LifePost>[];
    final coursePosts =
        _categoryPosts(
          widget.monthPostsAsync,
          heroPost: heroPost,
          matches: lifePostIsCourseLike,
        ).value ??
        const <LifePost>[];
    final servingPosts =
        _categoryPosts(
          widget.monthPostsAsync,
          heroPost: heroPost,
          matches: lifePostIsServingLike,
        ).value ??
        const <LifePost>[];
    final prayerPosts =
        _categoryPosts(
          widget.monthPostsAsync,
          heroPost: heroPost,
          matches: lifePostIsPrayerLike,
        ).value ??
        const <LifePost>[];
    final eventPosts = eventPostsAsync.value ?? const <LifePost>[];
    final memberSession = widget.memberSession;
    final showUnreadBadges = memberSession != null;
    final unreadCounts = <LifeDashboardTab, int>{
      LifeDashboardTab.week: lifePostUnreadCount(
        weekPosts,
        enabled: showUnreadBadges,
      ),
      LifeDashboardTab.events: lifePostUnreadCount(
        eventPosts,
        enabled: showUnreadBadges,
      ),
    };
    final hubUnreadCounts = <LifeHubDestination, int>{
      LifeHubDestination.groups: lifePostUnreadCount(
        groupPosts,
        enabled: showUnreadBadges,
      ),
      LifeHubDestination.courses: lifePostUnreadCount(
        coursePosts,
        enabled: showUnreadBadges,
      ),
      LifeHubDestination.serving: lifePostUnreadCount(
        servingPosts,
        enabled: showUnreadBadges,
      ),
      LifeHubDestination.prayer: lifePostUnreadCount(
        prayerPosts,
        enabled: showUnreadBadges,
      ),
    };
    final hubSubtitles = _buildHubSubtitles(l10n, memberSession: memberSession);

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
              unreadCounts: hubUnreadCounts,
              isGuest: memberSession == null,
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
              unreadCounts: unreadCounts,
            ),
          ),
        ),
      ],
      body: TabBarView(
        controller: _tabController,
        children: [
          LifeWeekTabView(
            postsAsync: weekCardPostsAsync,
            onRetry: widget.onRetryWeekPosts,
            showNewcomerAction:
                widget.memberSessionResolved && memberSession == null,
            showUnreadBadges: showUnreadBadges,
            onSwitchToEvents: () => widget.onTabChanged(LifeDashboardTab.events),
          ),
          LifeEventsTabView(
            postsAsync: eventPostsAsync,
            onRetry: widget.onRetryMonthPosts,
            showUnreadBadges: showUnreadBadges,
            onSwitchToWeek: () => widget.onTabChanged(LifeDashboardTab.week),
          ),
        ],
      ),
    );
  }

  Map<LifeHubDestination, String> _buildHubSubtitles(
    AppLocalizations l10n, {
    required MemberSession? memberSession,
  }) {
    final groups = widget.groupsAsync.value ?? const <MinistryGroup>[];
    final myGroupsCount = groups.where((g) => g.isMember).length;
    final openGroupsCount = groups.where((g) => g.canApply).length;
    final groupsSubtitle = memberSession != null && myGroupsCount > 0
        ? '${l10n.groupMyGroupsTitle} · $myGroupsCount'
        : openGroupsCount > 0
        ? '${l10n.lifeGroupsFilterOpen} · $openGroupsCount'
        : l10n.groupsTitle;

    final courses = widget.coursesAsync.value ?? const <CourseLearning>[];
    final enrolledCoursesCount = courses.where((c) => c.isEnrolled).length;
    final openCoursesCount = courses.where((c) => c.canEnroll).length;
    final coursesSubtitle = memberSession != null && enrolledCoursesCount > 0
        ? l10n.mineLifeCoursesCountLabel(enrolledCoursesCount)
        : openCoursesCount > 0
        ? '${l10n.courseStatusOpen} · $openCoursesCount'
        : l10n.coursesTitle;

    final assignments =
        widget.servingAsync.value ?? const <ServingAssignment>[];
    final pendingServingCount = assignments
        .where((a) => a.status == 'scheduled')
        .length;
    final servingSubtitle = memberSession == null
        ? l10n.servingTitle
        : pendingServingCount > 0
        ? '${l10n.lifeServingSummaryPending} · $pendingServingCount'
        : assignments.isNotEmpty
        ? l10n.mineLifeServingCountLabel(assignments.length)
        : l10n.servingTitle;

    final careRequests =
        widget.careRequestsAsync.value ?? const <CareRequest>[];
    final activeCareCount = careRequests.where((c) => c.isActive).length;
    final prayerSubtitle = !widget.prayerEnabled
        ? l10n.careTitle
        : memberSession != null && activeCareCount > 0
        ? '${l10n.careTitle} · $activeCareCount'
        : '${l10n.prayerTitle} · ${l10n.careTitle}';

    return {
      LifeHubDestination.groups: groupsSubtitle,
      LifeHubDestination.courses: coursesSubtitle,
      LifeHubDestination.serving: servingSubtitle,
      LifeHubDestination.prayer: prayerSubtitle,
    };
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

AsyncValue<List<LifePost>> _categoryPosts(
  AsyncValue<List<LifePost>> source, {
  required LifePost? heroPost,
  required bool Function(LifePost post) matches,
}) {
  return source.whenData(
    (posts) => _withoutHero(posts.where(matches).toList(), heroPost),
  );
}

List<LifePost> _withoutHero(List<LifePost> posts, LifePost? heroPost) {
  if (heroPost == null) {
    return posts;
  }
  return posts.where((post) => post.id != heroPost.id).toList();
}
