import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/identity/member_session_repository.dart';
import '../../../../l10n/app_localizations.dart';
import '../../domain/care_request.dart';
import '../../domain/course_learning.dart';
import '../../domain/ministry_group.dart';
import '../../domain/serving_assignment.dart';
import 'life_hub_destination.dart';

Map<LifeHubDestination, String> lifeHubSubtitles(
  AppLocalizations l10n, {
  required MemberSession? memberSession,
  required bool prayerEnabled,
  required AsyncValue<List<MinistryGroup>> groupsAsync,
  required AsyncValue<List<CourseLearning>> coursesAsync,
  required AsyncValue<List<ServingAssignment>> servingAsync,
  required AsyncValue<List<CareRequest>> careRequestsAsync,
}) {
  final groups = groupsAsync.value ?? const <MinistryGroup>[];
  final myGroupsCount = groups.where((g) => g.isMember).length;
  final openGroupsCount = groups.where((g) => g.canApply).length;
  final groupsSubtitle = memberSession != null && myGroupsCount > 0
      ? '${l10n.groupMyGroupsTitle} · $myGroupsCount'
      : openGroupsCount > 0
      ? '${l10n.lifeGroupsFilterOpen} · $openGroupsCount'
      : l10n.groupsTitle;

  final courses = coursesAsync.value ?? const <CourseLearning>[];
  final enrolledCoursesCount = courses.where((c) => c.isEnrolled).length;
  final openCoursesCount = courses.where((c) => c.canEnroll).length;
  final coursesSubtitle = memberSession != null && enrolledCoursesCount > 0
      ? l10n.mineLifeCoursesCountLabel(enrolledCoursesCount)
      : openCoursesCount > 0
      ? '${l10n.courseStatusOpen} · $openCoursesCount'
      : l10n.coursesTitle;

  final assignments = servingAsync.value ?? const <ServingAssignment>[];
  final pendingServingCount = assignments
      .where((a) => a.status == 'scheduled')
      .length;
  final servingSubtitle = memberSession == null
      ? l10n.servingTitle
      : pendingServingCount > 0
      ? '${l10n.lifeServingSummaryPending} · $pendingServingCount'
      : assignments.isNotEmpty
      ? l10n.mineLifeServingCountLabel(assignments.length)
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
