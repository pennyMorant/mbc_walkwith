import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_unread_count_badge.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../../../theme/app_colors.dart';
import 'life_hub_destination.dart';

class LifeHubBentoCell extends StatelessWidget {
  const LifeHubBentoCell({
    super.key,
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
