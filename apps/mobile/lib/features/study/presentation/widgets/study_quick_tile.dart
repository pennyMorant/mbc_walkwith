import 'package:flutter/material.dart';

import '../../../../shared/widgets/md3_expressive.dart';
import '../../../../theme/app_colors.dart';

class StudyQuickTile extends StatelessWidget {
  const StudyQuickTile({
    super.key,
    required this.borderRadius,
    required this.icon,
    required this.badgeBg,
    required this.badgeFg,
    required this.badgeShape,
    required this.title,
    required this.subtitle,
    required this.onTap,
    this.trailingBadge,
    this.progress,
  });

  final BorderRadius borderRadius;
  final IconData icon;
  final Color badgeBg;
  final Color badgeFg;
  final Md3ExpressiveBadgeShape badgeShape;
  final String title;
  final String subtitle;
  final VoidCallback onTap;
  final String? trailingBadge;
  final double? progress;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;

    return Material(
      color: colorScheme.tintedCardColor,
      borderRadius: borderRadius,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        borderRadius: borderRadius,
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(13),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                children: [
                  Md3ExpressiveIconBadge(
                    icon: icon,
                    backgroundColor: badgeBg,
                    foregroundColor: badgeFg,
                    shape: badgeShape,
                    size: 34,
                    iconSize: 18,
                  ),
                  const Spacer(),
                  // A neutral pill: the continue-reading card is the Study
                  // home's one primary-container fill.
                  if (trailingBadge != null)
                    DecoratedBox(
                      decoration: BoxDecoration(
                        color: colorScheme.surfaceContainerHighest,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 2,
                        ),
                        child: Text(
                          trailingBadge!,
                          style: theme.textTheme.labelSmall?.copyWith(
                            color: colorScheme.onSurface,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 10),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  // Never cut: "Search a phrase or keywords" takes two
                  // lines on a 360 px phone, and Spanish, larger text or a
                  // long plan title more. The row's IntrinsicHeight keeps
                  // both tiles the same height.
                  Text(
                    title,
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    style: theme.textTheme.bodySmall?.copyWith(
                      color: colorScheme.onSurfaceVariant,
                    ),
                  ),
                  if (progress != null) ...[
                    const SizedBox(height: 6),
                    Md3ExpressiveProgressBar(value: progress!, height: 5),
                  ],
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
