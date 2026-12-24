import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/identity/member_session_repository.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../care/domain/care_request.dart';
import '../../../courses/domain/course_learning.dart';
import '../../../groups/domain/ministry_group.dart';
import '../../domain/member_participation.dart';
import 'life_hub_destination.dart';

/// Hub subtitles. The member's own counts come from [participation], the
/// same source as Mine; the visible catalogs only give the open counts. The
/// lists are as `memberStateFor` shows them, a value only while it is this
/// member's, so a count that is not known to be theirs falls back to the
/// next subtitle rather than showing a previous member's or zero.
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
  final myGroupCount = mine?.groupCount ?? 0;
  final groupsSubtitle = myGroupCount > 0
      ? '${l10n.groupMyGroupsTitle} · $myGroupCount'
      : openGroupsCount > 0
      ? '${l10n.lifeGroupsFilterOpen} · $openGroupsCount'
      : l10n.groupsTitle;

  final courses = coursesAsync.value ?? const <CourseLearning>[];
  final openCoursesCount = courses.where((c) => c.canEnroll).length;
  final myCourseCount = mine?.courseCount ?? 0;
  final coursesSubtitle = myCourseCount > 0
      ? l10n.mineLifeCoursesCountLabel(myCourseCount)
      : openCoursesCount > 0
      ? '${l10n.courseStatusOpen} · $openCoursesCount'
      : l10n.coursesTitle;

  final pendingServingCount = mine?.servingAwaitingResponseCount ?? 0;
  final myServingCount = mine?.servingCount ?? 0;
  final servingSubtitle = pendingServingCount > 0
      ? '${l10n.lifeServingSummaryPending} · $pendingServingCount'
      : myServingCount > 0
      ? l10n.mineLifeServingCountLabel(myServingCount)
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
