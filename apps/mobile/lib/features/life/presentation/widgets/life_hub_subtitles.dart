import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/identity/member_session_repository.dart';
import '../../../../l10n/app_localizations.dart';
import '../../domain/care_request.dart';
import '../../domain/course_learning.dart';
import '../../domain/member_participation.dart';
import '../../domain/ministry_group.dart';
import 'life_hub_destination.dart';

/// Hub subtitles. The member's own counts come from [participation], the
/// same source as Mine; the visible catalogs only give the open counts.
Map<LifeHubDestination, String> lifeHubSubtitles(
  AppLocalizations l10n, {
  required MemberSession? memberSession,
  required bool prayerEnabled,
  required MemberParticipation? participation,
  required AsyncValue<List<MinistryGroup>> groupsAsync,
  required AsyncValue<List<CourseLearning>> coursesAsync,
  required AsyncValue<List<CareRequest>> careRequestsAsync,
}) {
  final mine = memberSession == null ? null : participation;

  final groups = groupsAsync.value ?? const <MinistryGroup>[];
  final openGroupsCount = groups.where((g) => g.canApply).length;
  final groupsSubtitle = mine != null && mine.groupCount > 0
      ? '${l10n.groupMyGroupsTitle} · ${mine.groupCount}'
      : openGroupsCount > 0
      ? '${l10n.lifeGroupsFilterOpen} · $openGroupsCount'
      : l10n.groupsTitle;

  final courses = coursesAsync.value ?? const <CourseLearning>[];
  final openCoursesCount = courses.where((c) => c.canEnroll).length;
  final coursesSubtitle = mine != null && mine.courseCount > 0
      ? l10n.mineLifeCoursesCountLabel(mine.courseCount)
      : openCoursesCount > 0
      ? '${l10n.courseStatusOpen} · $openCoursesCount'
      : l10n.coursesTitle;

  final pendingServingCount = mine?.servingAwaitingResponseCount ?? 0;
  final servingSubtitle = mine == null
      ? l10n.servingTitle
      : pendingServingCount > 0
      ? '${l10n.lifeServingSummaryPending} · $pendingServingCount'
      : mine.servingCount > 0
      ? l10n.mineLifeServingCountLabel(mine.servingCount)
      : l10n.servingTitle;

  final careRequests = careRequestsAsync.value ?? const <CareRequest>[];
  final activeCareCount = careRequests.where((c) => c.isActive).length;
  final prayerSubtitle = !prayerEnabled
      ? l10n.careTitle
      : memberSession != null && activeCareCount > 0
      ? '${l10n.careTitle} · $activeCareCount'
      : '${l10n.prayerTitle} · ${l10n.careTitle}';

  return {
    LifeHubDestination.groups: groupsSubtitle,
    LifeHubDestination.courses: coursesSubtitle,
    LifeHubDestination.serving: servingSubtitle,
    LifeHubDestination.prayer: prayerSubtitle,
  };
}
