import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_unread_count_badge.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../../../theme/app_colors.dart';

enum LifeHubDestination {
  groups,
  courses,
  serving,
  prayer;

  String label(AppLocalizations l10n) {
    return switch (this) {
      LifeHubDestination.groups => l10n.lifeTabGroups,
      LifeHubDestination.courses => l10n.lifeTabCourses,
      LifeHubDestination.serving => l10n.lifeTabServing,
      LifeHubDestination.prayer => l10n.lifeTabPrayer,
    };
  }

  IconData get icon {
    return switch (this) {
      LifeHubDestination.groups => Icons.groups_outlined,
      LifeHubDestination.courses => Icons.school_outlined,
      LifeHubDestination.serving => Icons.volunteer_activism_outlined,
      LifeHubDestination.prayer => Icons.favorite_border_rounded,
    };
  }
}

class LifeMinistryHubGrid extends StatelessWidget {
  const LifeMinistryHubGrid({
    super.key,
    required this.onSelect,
    this.subtitles = const {},
    this.unreadCounts = const {},
    this.isGuest = false,
  });

  final ValueChanged<LifeHubDestination> onSelect;
  final Map<LifeHubDestination, String> subtitles;
  final Map<LifeHubDestination, int> unreadCounts;
  final bool isGuest;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final textScale = MediaQuery.textScalerOf(context).scale(1);

    return LayoutBuilder(
      builder: (context, constraints) {
        final singleColumn = constraints.maxWidth < 280 || textScale > 1.45;
        final destinations = LifeHubDestination.values;

        if (singleColumn) {
          return Column(
            children: [
              for (var i = 0; i < destinations.length; i++) ...[
                _HubBentoCell(
                  destination: destinations[i],
                  title: destinations[i].label(l10n),
                  subtitle: subtitles[destinations[i]] ?? '',
                  unreadCount: unreadCounts[destinations[i]] ?? 0,
                  borderRadius: Md3ExpressiveTokens.segmentedRadius(
                    i,
                    destinations.length,
                  ),
                  isFocal: destinations[i] == LifeHubDestination.groups,
                  isLocked:
                      isGuest && destinations[i] == LifeHubDestination.serving,
                  onTap: () => onSelect(destinations[i]),
                ),
                if (i < destinations.length - 1)
                  const SizedBox(height: Md3ExpressiveTokens.seamGap),
              ],
            ],
          );
        }

        return Column(
          children: [
            IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(
                    child: _HubBentoCell(
                      destination: LifeHubDestination.groups,
                      title: LifeHubDestination.groups.label(l10n),
                      subtitle: subtitles[LifeHubDestination.groups] ?? '',
                      unreadCount: unreadCounts[LifeHubDestination.groups] ?? 0,
                      borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                        isTop: true,
                        isBottom: false,
                        isLeft: true,
                        isRight: false,
                      ),
                      isFocal: true,
                      isLocked: false,
                      onTap: () => onSelect(LifeHubDestination.groups),
                    ),
                  ),
                  const SizedBox(width: Md3ExpressiveTokens.seamGap),
                  Expanded(
                    child: _HubBentoCell(
                      destination: LifeHubDestination.courses,
                      title: LifeHubDestination.courses.label(l10n),
                      subtitle: subtitles[LifeHubDestination.courses] ?? '',
                      unreadCount:
                          unreadCounts[LifeHubDestination.courses] ?? 0,
                      borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                        isTop: true,
                        isBottom: false,
                        isLeft: false,
                        isRight: true,
                      ),
                      isFocal: false,
                      isLocked: false,
                      onTap: () => onSelect(LifeHubDestination.courses),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: Md3ExpressiveTokens.seamGap),
            IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Expanded(
                    child: _HubBentoCell(
                      destination: LifeHubDestination.serving,
                      title: LifeHubDestination.serving.label(l10n),
                      subtitle: subtitles[LifeHubDestination.serving] ?? '',
                      unreadCount:
                          unreadCounts[LifeHubDestination.serving] ?? 0,
                      borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                        isTop: false,
                        isBottom: true,
                        isLeft: true,
                        isRight: false,
                      ),
                      isFocal: false,
                      isLocked: isGuest,
                      onTap: () => onSelect(LifeHubDestination.serving),
                    ),
                  ),
                  const SizedBox(width: Md3ExpressiveTokens.seamGap),
                  Expanded(
                    child: _HubBentoCell(
                      destination: LifeHubDestination.prayer,
                      title: LifeHubDestination.prayer.label(l10n),
                      subtitle: subtitles[LifeHubDestination.prayer] ?? '',
                      unreadCount: unreadCounts[LifeHubDestination.prayer] ?? 0,
                      borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                        isTop: false,
                        isBottom: true,
                        isLeft: false,
                        isRight: true,
                      ),
                      isFocal: false,
                      isLocked: false,
                      onTap: () => onSelect(LifeHubDestination.prayer),
                    ),
                  ),
                ],
              ),
            ),
          ],
        );
      },
    );
  }
}

class _HubBentoCell extends StatelessWidget {
  const _HubBentoCell({
    required this.destination,
    required this.title,
    required this.subtitle,
    required this.unreadCount,
    required this.borderRadius,
    required this.isFocal,
    required this.isLocked,
    required this.onTap,
  });

  final LifeHubDestination destination;
  final String title;
  final String subtitle;
  final int unreadCount;
  final BorderRadius borderRadius;
  final bool isFocal;
  final bool isLocked;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final (badgeBg, badgeFg, badgeShape) = _badgeStyle(colorScheme);
    final hasUnread = unreadCount > 0;
    final surfaceColor = isFocal
        ? colorScheme.primaryContainer
        : colorScheme.tintedCardColor;
    final titleColor = isFocal
        ? colorScheme.onPrimaryContainer
        : colorScheme.onSurface;
    final subtitleColor = isFocal
        ? colorScheme.onPrimaryContainer.withValues(alpha: 0.78)
        : colorScheme.onSurfaceVariant;

    return Semantics(
      button: true,
      label: hasUnread
          ? l10n.unreadCountSemanticLabel(title, unreadCount)
          : title,
      child: Material(
        color: surfaceColor,
        borderRadius: borderRadius,
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          borderRadius: borderRadius,
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(15),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Md3ExpressiveIconBadge(
                      icon: destination.icon,
                      backgroundColor: badgeBg,
                      foregroundColor: badgeFg,
                      shape: badgeShape,
                      size: 38,
                      iconSize: 20,
                    ),
                    const Spacer(),
                    if (hasUnread)
                      AppUnreadCountBadge(count: unreadCount)
                    else if (isLocked)
                      Icon(
                        Icons.lock_outline_rounded,
                        size: 16,
                        color: subtitleColor,
                      )
                    else
                      Icon(
                        Icons.chevron_right_rounded,
                        size: 18,
                        color: subtitleColor,
                      ),
                  ],
                ),
                const SizedBox(height: 12),
                Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                    color: titleColor,
                  ),
                ),
                if (subtitle.isNotEmpty) ...[
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: subtitleColor,
                      height: 1.3,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }

  (Color, Color, Md3ExpressiveBadgeShape) _badgeStyle(ColorScheme colorScheme) {
    return switch (destination) {
      LifeHubDestination.groups => (
        colorScheme.primary,
        colorScheme.onPrimary,
        Md3ExpressiveBadgeShape.pill,
      ),
      LifeHubDestination.courses => (
        colorScheme.secondaryContainer,
        colorScheme.onSecondaryContainer,
        Md3ExpressiveBadgeShape.squircle,
      ),
      LifeHubDestination.serving => (
        colorScheme.tertiaryContainer,
        colorScheme.onTertiaryContainer,
        Md3ExpressiveBadgeShape.leaf,
      ),
      LifeHubDestination.prayer => (
        colorScheme.errorContainer,
        colorScheme.onErrorContainer,
        Md3ExpressiveBadgeShape.arch,
      ),
    };
  }
}
