import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_unread_count_badge.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../../../theme/app_colors.dart';

enum LifeDashboardTab {
  week,
  events;

  String label(AppLocalizations l10n) {
    return switch (this) {
      LifeDashboardTab.week => l10n.lifeTabWeek,
      LifeDashboardTab.events => l10n.lifeTabEvents,
    };
  }
}

class LifeDashboardTabBarHeader extends SliverPersistentHeaderDelegate {
  LifeDashboardTabBarHeader({
    required this.tabBar,
    this.textScale = 1.0,
  });

  final Widget tabBar;
  final double textScale;

  double get _trackHeight {
    final clampedScale = textScale.clamp(1.0, 1.4);
    return (46 * clampedScale).clamp(46.0, 62.0);
  }

  @override
  double get minExtent => _trackHeight + 16;

  @override
  double get maxExtent => _trackHeight + 16;

  @override
  Widget build(
    BuildContext context,
    double shrinkOffset,
    bool overlapsContent,
  ) {
    final colorScheme = Theme.of(context).colorScheme;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: colorScheme.scaffoldBg,
        border: Border(
          bottom: BorderSide(
            color: overlapsContent
                ? colorScheme.subtleOutline
                : Colors.transparent,
          ),
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 6, 20, 10),
        child: Center(child: tabBar),
      ),
    );
  }

  @override
  bool shouldRebuild(LifeDashboardTabBarHeader oldDelegate) {
    return oldDelegate.tabBar != tabBar || oldDelegate.textScale != textScale;
  }
}

class LifeDashboardBentoTabBar extends StatelessWidget {
  const LifeDashboardBentoTabBar({
    super.key,
    required this.controller,
    required this.unreadCounts,
  });

  final TabController controller;
  final Map<LifeDashboardTab, int> unreadCounts;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;

    return Md3ExpressiveBentoTabControllerBar(
      controller: controller,
      items: [
        for (final tab in LifeDashboardTab.values)
          Md3ExpressiveBentoTabItem<int>(
            value: tab.index,
            label: tab.label(l10n),
            trailing: (unreadCounts[tab] ?? 0) > 0
                ? AppUnreadCountBadge(count: unreadCounts[tab]!)
                : null,
            semanticLabel: (unreadCounts[tab] ?? 0) > 0
                ? l10n.unreadCountSemanticLabel(
                    tab.label(l10n),
                    unreadCounts[tab]!,
                  )
                : null,
          ),
      ],
    );
  }
}

class LifeDashboardTabLabel extends StatelessWidget {
  const LifeDashboardTabLabel({
    super.key,
    required this.label,
    required this.unreadCount,
  });

  final String label;
  final int unreadCount;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final hasUnread = unreadCount > 0;
    return Semantics(
      label: hasUnread
          ? l10n.unreadCountSemanticLabel(label, unreadCount)
          : label,
      child: ExcludeSemantics(
        child: Row(
          mainAxisSize: MainAxisSize.min,
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
            if (hasUnread) ...[
              const SizedBox(width: 6),
              AppUnreadCountBadge(count: unreadCount),
            ],
          ],
        ),
      ),
    );
  }
}
