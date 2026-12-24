import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../l10n/app_localizations.dart';
import '../../domain/life_post.dart';
import 'life_dashboard_support_widgets.dart';
import 'life_post_feed_sliver.dart';

class LifeWeekTabView extends StatelessWidget {
  const LifeWeekTabView({
    super.key,
    required this.postsAsync,
    required this.onRetry,
    required this.showNewcomerAction,
    required this.showUnreadBadges,
    this.onSwitchToEvents,
  });

  final AsyncValue<List<LifePost>> postsAsync;
  final VoidCallback onRetry;
  final bool showNewcomerAction;
  final bool showUnreadBadges;
  final VoidCallback? onSwitchToEvents;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;

    return LifeTabScrollView(
      storageKey: const PageStorageKey<String>('life-week-tab'),
      slivers: [
        if (showNewcomerAction)
          const SliverToBoxAdapter(child: LifeNewcomerActionCard()),
        LifePostFeedSliver(
          postsAsync: postsAsync,
          onRetry: onRetry,
          emptyBody: l10n.lifeTabWeekEmpty,
          showEmpty: true,
          compactBody: true,
          compactEmpty: showNewcomerAction,
          emptyActionLabel: onSwitchToEvents != null ? l10n.lifeTabEvents : null,
          onEmptyAction: onSwitchToEvents,
          showRegistrationDetails: true,
          showUnreadBadge: showUnreadBadges,
        ),
      ],
    );
  }
}

class LifeEventsTabView extends StatelessWidget {
  const LifeEventsTabView({
    super.key,
    required this.postsAsync,
    required this.onRetry,
    required this.showUnreadBadges,
    this.onSwitchToWeek,
  });

  final AsyncValue<List<LifePost>> postsAsync;
  final VoidCallback onRetry;
  final bool showUnreadBadges;
  final VoidCallback? onSwitchToWeek;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return LifeTabScrollView(
      storageKey: const PageStorageKey<String>('life-events-tab'),
      slivers: [
        LifePostFeedSliver(
          postsAsync: postsAsync,
          onRetry: onRetry,
          emptyBody: l10n.lifeTabEventsEmpty,
          showEmpty: true,
          emptyActionLabel: onSwitchToWeek != null ? l10n.lifeTabWeek : null,
          onEmptyAction: onSwitchToWeek,
          showRegistrationDetails: true,
          showUnreadBadge: showUnreadBadges,
        ),
      ],
    );
  }
}
