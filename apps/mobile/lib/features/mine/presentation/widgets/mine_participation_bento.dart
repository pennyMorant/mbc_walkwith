import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/app_routes.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import 'mine_bento_tile.dart';

class MineParticipationBento extends StatelessWidget {
  const MineParticipationBento({
    super.key,
    required this.primaryGroupName,
    required this.coursesCount,
    required this.servingCount,
  });

  final String? primaryGroupName;
  final int coursesCount;
  final int servingCount;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;

    return Column(
      children: [
        IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(
                child: MineBentoTile(
                  title: l10n.groupMyGroupsTitle,
                  subtitle: primaryGroupName ?? l10n.memberNoGroupLabel,
                  icon: Icons.groups_outlined,
                  badgeBg: colorScheme.primary,
                  badgeFg: colorScheme.onPrimary,
                  badgeShape: Md3ExpressiveBadgeShape.pill,
                  isFocal: true,
                  borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                    isTop: true,
                    isBottom: false,
                    isLeft: true,
                    isRight: false,
                  ),
                  onTap: () => context.pushNamed(AppRouteNames.myGroups),
                ),
              ),
              const SizedBox(width: Md3ExpressiveTokens.seamGap),
              Expanded(
                child: MineBentoTile(
                  title: l10n.courseMyCoursesTitle,
                  subtitle: l10n.mineLifeCoursesCountLabel(coursesCount),
                  icon: Icons.school_outlined,
                  badgeBg: colorScheme.secondaryContainer,
                  badgeFg: colorScheme.onSecondaryContainer,
                  badgeShape: Md3ExpressiveBadgeShape.squircle,
                  isFocal: false,
                  borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                    isTop: true,
                    isBottom: false,
                    isLeft: false,
                    isRight: true,
                  ),
                  onTap: () => context.pushNamed(AppRouteNames.myCourses),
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
                child: MineBentoTile(
                  title: l10n.servingTitle,
                  subtitle: l10n.mineLifeServingCountLabel(servingCount),
                  icon: Icons.volunteer_activism_outlined,
                  badgeBg: colorScheme.tertiaryContainer,
                  badgeFg: colorScheme.onTertiaryContainer,
                  badgeShape: Md3ExpressiveBadgeShape.leaf,
                  isFocal: false,
                  borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                    isTop: false,
                    isBottom: true,
                    isLeft: true,
                    isRight: false,
                  ),
                  onTap: () => context.pushNamed(AppRouteNames.myServing),
                ),
              ),
              const SizedBox(width: Md3ExpressiveTokens.seamGap),
              Expanded(
                child: MineBentoTile(
                  title: l10n.myEventRegistrationsTitle,
                  subtitle: l10n.lifeTabEvents,
                  icon: Icons.event_available_outlined,
                  badgeBg: colorScheme.secondaryContainer,
                  badgeFg: colorScheme.onSecondaryContainer,
                  badgeShape: Md3ExpressiveBadgeShape.arch,
                  isFocal: false,
                  borderRadius: Md3ExpressiveTokens.bentoCellRadius(
                    isTop: false,
                    isBottom: true,
                    isLeft: false,
                    isRight: true,
                  ),
                  onTap: () =>
                      context.pushNamed(AppRouteNames.myEventRegistrations),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
