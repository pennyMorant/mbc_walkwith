import 'package:flutter/material.dart';

import '../../../../shared/widgets/md3_expressive.dart';
import '../../../../theme/app_colors.dart';

class MineBentoTile extends StatelessWidget {
  const MineBentoTile({
    super.key,
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.badgeBg,
    required this.badgeFg,
    required this.badgeShape,
    required this.isFocal,
    required this.borderRadius,
    required this.onTap,
  });

  final String title;
  final String subtitle;
  final IconData icon;
  final Color badgeBg;
  final Color badgeFg;
  final Md3ExpressiveBadgeShape badgeShape;
  final bool isFocal;
  final BorderRadius borderRadius;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final bgColor = isFocal
        ? colorScheme.primaryContainer
        : colorScheme.tintedCardColor;
    final fgColor = isFocal
        ? colorScheme.onPrimaryContainer
        : colorScheme.onSurface;
    final subColor = isFocal
        ? colorScheme.onPrimaryContainer.withValues(alpha: 0.78)
        : colorScheme.onSurfaceVariant;

    return Material(
      color: bgColor,
      borderRadius: borderRadius,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        borderRadius: borderRadius,
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Md3ExpressiveIconBadge(
                    icon: icon,
                    backgroundColor: badgeBg,
                    foregroundColor: badgeFg,
                    shape: badgeShape,
                    size: 36,
                    iconSize: 19,
                  ),
                  const Spacer(),
                  Icon(Icons.chevron_right_rounded, size: 18, color: subColor),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.titleSmall?.copyWith(
                  color: fgColor,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                subtitle,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.bodySmall?.copyWith(color: subColor),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
