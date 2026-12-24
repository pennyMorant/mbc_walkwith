import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../domain/life_post.dart';
import '../../domain/life_post_classification.dart';
import 'life_dashboard_tab_bar.dart';
import 'life_hub_destination.dart';
import 'life_post_read_state.dart';

/// Life feed posts split into the dashboard tab lists and hub categories, with
/// the Sunday hero post left out, plus the unread badge counts for each.
///
/// The feeds and the hero are as `memberStateFor` shows them: a value only
/// while it is this member's, kept through a refresh that fails. Read state
/// never counts a previous member's posts, and the bulletin is left out of
/// the lists exactly when the hero card shows it.
class LifeDashboardPostBuckets {
  const LifeDashboardPostBuckets({
    required this.weekCardPostsAsync,
    required this.eventPostsAsync,
    required this.unreadCounts,
    required this.hubUnreadCounts,
  });

  factory LifeDashboardPostBuckets.fromFeeds({
    required AsyncValue<List<LifePost>> weekPostsAsync,
    required AsyncValue<List<LifePost>> monthPostsAsync,
    required AsyncValue<LifePost?> heroPostAsync,
    required bool showUnreadBadges,
  }) {
    final heroPost = heroPostAsync.value;
    final weekPosts = weekPostsAsync.value ?? const <LifePost>[];
    final weekCardPostsAsync = weekPostsAsync.whenData(
      (posts) => _withoutHero(posts, heroPost),
    );
    final eventPostsAsync = _categoryPosts(
      monthPostsAsync,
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
          monthPostsAsync,
          heroPost: heroPost,
          matches: lifePostIsGroupLike,
        ).value ??
        const <LifePost>[];
    final coursePosts =
        _categoryPosts(
          monthPostsAsync,
          heroPost: heroPost,
          matches: lifePostIsCourseLike,
        ).value ??
        const <LifePost>[];
    final servingPosts =
        _categoryPosts(
          monthPostsAsync,
          heroPost: heroPost,
          matches: lifePostIsServingLike,
        ).value ??
        const <LifePost>[];
    final prayerPosts =
        _categoryPosts(
          monthPostsAsync,
          heroPost: heroPost,
          matches: lifePostIsPrayerLike,
        ).value ??
        const <LifePost>[];
    final eventPosts = eventPostsAsync.value ?? const <LifePost>[];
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
    return LifeDashboardPostBuckets(
      weekCardPostsAsync: weekCardPostsAsync,
      eventPostsAsync: eventPostsAsync,
      unreadCounts: unreadCounts,
      hubUnreadCounts: hubUnreadCounts,
    );
  }

  final AsyncValue<List<LifePost>> weekCardPostsAsync;
  final AsyncValue<List<LifePost>> eventPostsAsync;
  final Map<LifeDashboardTab, int> unreadCounts;
  final Map<LifeHubDestination, int> hubUnreadCounts;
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
