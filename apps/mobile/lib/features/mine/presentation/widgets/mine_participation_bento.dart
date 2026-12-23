import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/app_routes.dart';
import '../../../../core/identity/member_session_repository.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/md3_expressive.dart';
import '../../../life/domain/member_participation.dart';
import '../member_group_name.dart';
import 'mine_bento_tile.dart';

/// The member's groups, courses and serving, counted by
/// [MemberParticipation] like the Life hub. The group is named by
/// [memberGroupLabel], like the profile page.
class MineParticipationBento extends StatelessWidget {
  const MineParticipationBento({
    super.key,
    required this.member,
    required this.participation,
  });

  final MemberProfile member;

  /// Null until it loads, or when it could not: the tiles then show no count
  /// rather than "no group" or zero.
  final MemberParticipation? participation;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    final mine = participation;

    return Column(
      children: [
        IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(
                child: MineBentoTile(
                  title: l10n.groupMyGroupsTitle,
                  subtitle:
                      memberGroupLabel(l10n, member, mine?.groups) ?? _unknown,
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
                  subtitle: mine == null
                      ? _unknown
                      : l10n.mineLifeCoursesCountLabel(mine.courseCount),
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
                  subtitle: mine == null
                      ? _unknown
                      : l10n.mineLifeServingCountLabel(mine.servingCount),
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

const _unknown = '—';
