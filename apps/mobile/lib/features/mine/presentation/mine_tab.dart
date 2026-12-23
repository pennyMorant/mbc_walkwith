import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/config/app_version.dart';
import '../../../core/settings/app_settings.dart';
import '../../../core/settings/app_settings_repository.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/widgets/app_unread_count_badge.dart';
import '../../../shared/widgets/md3_expressive.dart';
import '../../../theme/app_colors.dart';
import '../../discipleship/presentation/widgets/mine_discipleship_card.dart';
import '../../life/data/course_repository.dart';
import '../../life/data/group_repository.dart';
import '../../life/data/serving_repository.dart';
import '../../life/domain/course_learning.dart';
import '../../life/domain/ministry_group.dart';
import '../../life/domain/serving_assignment.dart';
import '../../member_auth/data/member_session_repository.dart';
import '../../notifications/application/notification_inbox_provider.dart';
import '../../shell/widgets/shell_app_bar.dart';
import 'widgets/member_session_card.dart';
import 'widgets/mine_reading_plan_card.dart';

class MineTab extends ConsumerWidget {
  const MineTab({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final notificationInbox = ref.watch(notificationInboxProvider);
    final memberSessionAsync = ref.watch(memberSessionProvider);
    final memberSession = memberSessionAsync.maybeWhen(
      data: (session) => session,
      orElse: () => null,
    );
    final settings = ref
        .watch(appSettingsProvider)
        .maybeWhen(
          data: (settings) => settings,
          orElse: () => AppSettings.unavailable,
        );
    // Avoid watching member-only endpoints while logged out.
    final groupsAsync = memberSession != null
        ? ref.watch(myMinistryGroupsProvider)
        : const AsyncData<List<MinistryGroup>>([]);
    final coursesAsync = memberSession != null
        ? ref.watch(myCoursesProvider)
        : const AsyncData<List<CourseLearning>>([]);
    final servingAsync = memberSession != null
        ? ref.watch(servingAssignmentsProvider)
        : const AsyncData<List<ServingAssignment>>([]);

    final serviceEntries = <_MineServiceEntry>[
      _MineServiceEntry(
        icon: Icons.notifications_outlined,
        title: l10n.notificationInboxTitle,
        unreadCount: notificationInbox.unreadCount,
        onTap: () => context.pushNamed(AppRouteNames.notifications),
      ),
      if (settings.givingEnabled)
        _MineServiceEntry(
          icon: Icons.volunteer_activism_outlined,
          title: l10n.mineGivingEntryTitle,
          onTap: () {
            if (memberSession == null) {
              context.pushNamed(AppRouteNames.memberLoginEmail);
              return;
            }
            context.pushNamed(AppRouteNames.givingHistory);
          },
        ),
      _MineServiceEntry(
        icon: Icons.tune_rounded,
        title: l10n.preferencesTitle,
        onTap: () => context.pushNamed(AppRouteNames.mineSettings),
      ),
      _MineServiceEntry(
        icon: Icons.info_outline_rounded,
        title: l10n.aboutTitle,
        trailingText: AppVersion.display,
        onTap: () => context.pushNamed(AppRouteNames.mineAbout),
      ),
    ];

    return Scaffold(
      appBar: ShellAppBar(
        title: l10n.mineTitle,
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
        children: [
          MemberSessionCard(
            session: memberSession,
            settings: settings,
            groupsAsync: groupsAsync,
            coursesAsync: coursesAsync,
            servingAsync: servingAsync,
            showParticipationChips: false,
          ),
          if (memberSession != null) ...[
            const SizedBox(height: 14),
            _MineParticipationBento(
              primaryGroupName: _primaryGroupName(
                memberSession.member,
                groupsAsync,
              ),
              coursesCount: _activeCourseCount(coursesAsync),
              servingCount: _servingCount(servingAsync),
            ),
          ],
          const SizedBox(height: 14),
          const MineReadingPlanCard(),
          if (memberSession != null) ...[
            const SizedBox(height: 12),
            const MineDiscipleshipCard(),
          ],
          const SizedBox(height: 14),
          Column(
            children: [
              for (var i = 0; i < serviceEntries.length; i++) ...[
                _MineServiceRow(
                  entry: serviceEntries[i],
                  index: i,
                  totalCount: serviceEntries.length,
                ),
                if (i < serviceEntries.length - 1)
                  const SizedBox(height: Md3ExpressiveTokens.seamGap),
              ],
            ],
          ),
        ],
      ),
    );
  }
}

class _MineParticipationBento extends StatelessWidget {
  const _MineParticipationBento({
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
                child: _MineBentoTile(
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
                child: _MineBentoTile(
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
                child: _MineBentoTile(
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
                child: _MineBentoTile(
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

class _MineBentoTile extends StatelessWidget {
  const _MineBentoTile({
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

class _MineServiceEntry {
  const _MineServiceEntry({
    required this.icon,
    required this.title,
    required this.onTap,
    this.unreadCount = 0,
    this.trailingText,
  });

  final IconData icon;
  final String title;
  final VoidCallback onTap;
  final int unreadCount;
  final String? trailingText;
}

class _MineServiceRow extends StatelessWidget {
  const _MineServiceRow({
    required this.entry,
    required this.index,
    required this.totalCount,
  });

  final _MineServiceEntry entry;
  final int index;
  final int totalCount;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;

    return Md3ExpressiveSegmentedRow(
      index: index,
      totalCount: totalCount,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      onTap: entry.onTap,
      child: Row(
        children: [
          Md3ExpressiveIconBadge(
            icon: entry.icon,
            backgroundColor: colorScheme.surfaceContainerHighest.withValues(
              alpha: 0.65,
            ),
            foregroundColor: colorScheme.onSurfaceVariant,
            shape: Md3ExpressiveBadgeShape.squircle,
            size: 36,
            iconSize: 20,
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Text(
              entry.title,
              style: theme.textTheme.titleMedium?.copyWith(
                fontSize: 15.5,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          if (entry.unreadCount > 0) ...[
            AppUnreadCountBadge(count: entry.unreadCount),
            const SizedBox(width: 8),
          ] else if (entry.trailingText != null) ...[
            Text(
              entry.trailingText!,
              style: theme.textTheme.labelMedium?.copyWith(
                color: colorScheme.onSurfaceVariant,
              ),
            ),
            const SizedBox(width: 6),
          ],
          Icon(
            Icons.chevron_right_rounded,
            size: 20,
            color: colorScheme.onSurfaceVariant,
          ),
        ],
      ),
    );
  }
}

String? _primaryGroupName(
  MemberProfile member,
  AsyncValue<List<MinistryGroup>> groupsAsync,
) {
  final groups = groupsAsync.maybeWhen(
    data: (groups) => groups,
    orElse: () => const <MinistryGroup>[],
  );
  final direct = groups.where((group) => group.id == member.fellowshipGroupId);
  if (direct.isNotEmpty) {
    return direct.first.name;
  }
  final active = groups.where((group) => group.isMember);
  return active.isEmpty ? member.fellowshipGroupId : active.first.name;
}

int _activeCourseCount(AsyncValue<List<CourseLearning>> coursesAsync) {
  return coursesAsync
      .maybeWhen(
        data: (courses) => courses,
        orElse: () => const <CourseLearning>[],
      )
      .where((course) => course.myEnrollmentStatus != 'cancelled')
      .length;
}

int _servingCount(AsyncValue<List<ServingAssignment>> servingAsync) {
  return servingAsync
      .maybeWhen(
        data: (items) => items,
        orElse: () => const <ServingAssignment>[],
      )
      .length;
}
