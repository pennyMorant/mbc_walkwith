import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/config/app_version.dart';
import '../../../core/identity/member_session_repository.dart';
import '../../../core/settings/app_settings.dart';
import '../../../core/settings/app_settings_repository.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/session_retry.dart';
import '../../../shared/widgets/app_error_state.dart';
import '../../../shared/widgets/app_loading_state.dart';
import '../../../shared/widgets/app_unread_count_badge.dart';
import '../../../shared/widgets/md3_expressive.dart';
import '../../discipleship/presentation/widgets/mine_discipleship_card.dart';
import '../../life/data/course_repository.dart';
import '../../life/data/group_repository.dart';
import '../../life/data/serving_repository.dart';
import '../../life/domain/course_learning.dart';
import '../../life/domain/ministry_group.dart';
import '../../life/domain/serving_assignment.dart';
import '../../notifications/application/notification_inbox_provider.dart';
import '../../shell/widgets/shell_app_bar.dart';
import 'widgets/member_session_card.dart';
import 'widgets/mine_participation_bento.dart';
import 'widgets/mine_reading_plan_card.dart';

class MineTab extends ConsumerWidget {
  const MineTab({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final notificationInbox = ref.watch(notificationInboxProvider);
    // Profile display. A reload keeps showing the member; only a settled
    // null is a guest, so a session that is still restoring shows neither.
    final memberSessionAsync = ref.watch(memberSessionProvider);
    final memberSession = memberSessionAsync.value;
    final isGuest = memberSessionAsync.hasValue && memberSession == null;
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
            if (isGuest) {
              context.pushNamed(AppRouteNames.memberLoginEmail);
            } else if (memberSession != null) {
              context.pushNamed(AppRouteNames.givingHistory);
            }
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
      appBar: ShellAppBar(title: l10n.mineTitle),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
        children: [
          if (memberSession != null || isGuest)
            MemberSessionCard(
              session: memberSession,
              settings: settings,
              groupsAsync: groupsAsync,
              coursesAsync: coursesAsync,
              servingAsync: servingAsync,
              showParticipationChips: false,
            )
          // A retry restores the session again; it shows as restoring, and
          // tapping again while it runs never starts it over.
          else if (memberSessionAsync.hasError && !memberSessionAsync.isLoading)
            Card(
              child: AppErrorState(
                title: l10n.memberSessionRestoreErrorTitle,
                body: l10n.memberSessionRestoreErrorBody,
                retryLabel: l10n.retryAction,
                onRetry: () => restoreSessionAgainIfFailed(ref),
              ),
            )
          else
            const Card(
              key: ValueKey('mine-session-restoring'),
              child: Padding(
                padding: EdgeInsets.all(24),
                child: AppLoadingState(),
              ),
            ),
          if (memberSession != null) ...[
            const SizedBox(height: 14),
            MineParticipationBento(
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
      .where((course) => !course.isEnrollmentCancelled)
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
