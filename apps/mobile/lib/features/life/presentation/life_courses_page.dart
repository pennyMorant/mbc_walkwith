import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/date_period.dart';
import '../../../shared/utils/session_retry.dart';
import '../../../shared/widgets/app_refresh_indicator.dart';
import '../../../shared/widgets/life_member_sign_in_card.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../../courses/application/course_providers.dart';
import '../../courses/domain/course_learning.dart';
import '../../courses/presentation/widgets/course_learning_section.dart';
import '../application/life_post_providers.dart';
import '../domain/life_post_classification.dart';
import '../domain/life_post_list_request.dart';
import 'widgets/life_post_feed_sliver.dart';
import 'widgets/life_subpage_filter_bar.dart';

enum _LifeCoursesFilter { all, inProgress, open }

class LifeCoursesPage extends ConsumerStatefulWidget {
  const LifeCoursesPage({super.key});

  @override
  ConsumerState<LifeCoursesPage> createState() => _LifeCoursesPageState();
}

class _LifeCoursesPageState extends ConsumerState<LifeCoursesPage> {
  _LifeCoursesFilter _filter = _LifeCoursesFilter.all;

  LifePostListRequest get _monthRequest {
    final period = DatePeriod.current(DatePeriodMode.month);
    return LifePostListRequest(
      limit: 80,
      loadAll: true,
      from: period.queryFrom,
      to: period.queryTo,
    );
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final monthRequest = _monthRequest;
    // Only chooses guest or member controls; course actions resolve the
    // member. A restoring session is neither guest nor member.
    final member = ref.watch(currentMemberProvider);
    final isSignedIn = member.value != null;
    final isGuest = member.hasValue && !isSignedIn;
    // Courses and posts as this member's (or this guest's): kept through a
    // refresh that fails, never a previous member's while they load again.
    final account = ref.watch(localAccountKeyProvider);
    final coursesAsync = ref.watch(coursesProvider).memberStateFor(account);
    final coursePostsAsync = ref
        .watch(lifePostListProvider(monthRequest))
        .memberStateFor(account)
        .whenData((posts) => posts.where(lifePostIsCourseLike).toList());
    final loadedCourses = coursesAsync.value;
    final allCourses = loadedCourses ?? const <CourseLearning>[];
    final activeFilter = !isSignedIn && _filter == _LifeCoursesFilter.inProgress
        ? _LifeCoursesFilter.all
        : _filter;
    final filteredCoursesAsync = coursesAsync.whenData(
      (courses) => _applyFilter(courses, activeFilter),
    );
    final continueCourse = _findContinueCourse(allCourses);
    final hasLoadedCourses = loadedCourses != null;
    final inProgressCount = allCourses.where((c) => c.isEnrolled).length;
    final openCount = allCourses.where((c) => c.canEnroll).length;

    return Scaffold(
      appBar: SecondaryAppBar(
        title: l10n.lifeTabCourses,
        onBack: () => _goBack(context),
      ),
      body: AppRefreshIndicator(
        onRefresh: () async {
          final restore = restoreSessionForRefresh(ref);
          if (restore != null) {
            return restore;
          }
          await Future.wait([
            ref.refresh(coursesProvider.future),
            ref.refresh(lifePostListProvider(monthRequest).future),
          ]);
        },
        showsContent: coursesAsync.hasValue || coursePostsAsync.hasValue,
        child: CustomScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [
            const SliverToBoxAdapter(child: SizedBox(height: 4)),
            if (isSignedIn && continueCourse != null)
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(20, 4, 20, 12),
                  child: _ContinueLearningHeroCard(
                    course: continueCourse,
                    onContinue: () => context.pushNamed(
                      AppRouteNames.courseDetail,
                      pathParameters: {'courseId': continueCourse.id},
                    ),
                  ),
                ),
              ),
            SliverToBoxAdapter(
              child: LifeSubpageFilterBar<_LifeCoursesFilter>(
                selected: activeFilter,
                onSelected: (value) => setState(() => _filter = value),
                options: [
                  LifeSubpageFilterOption(
                    value: _LifeCoursesFilter.all,
                    label: l10n.lifeFilterAll,
                    count: hasLoadedCourses ? allCourses.length : null,
                  ),
                  if (isSignedIn)
                    LifeSubpageFilterOption(
                      value: _LifeCoursesFilter.inProgress,
                      label: l10n.lifeCoursesFilterInProgress,
                      count: hasLoadedCourses ? inProgressCount : null,
                    ),
                  LifeSubpageFilterOption(
                    value: _LifeCoursesFilter.open,
                    label: l10n.courseStatusOpen,
                    count: hasLoadedCourses ? openCount : null,
                  ),
                ],
              ),
            ),
            LifePostFeedSliver(
              postsAsync: coursePostsAsync,
              onRetry: () => retryAfterSessionError(
                ref,
                lifePostListProvider(monthRequest),
              ),
              emptyBody: '',
              showEmpty: false,
              compactBody: true,
              showRegistrationDetails: true,
              showUnreadBadge: isSignedIn,
            ),
            if (isGuest)
              SliverToBoxAdapter(
                child: LifeMemberSignInCard(
                  onSignIn: () => context.goNamed(AppRouteNames.mine),
                ),
              ),
            SliverToBoxAdapter(
              child: CourseLearningSection(
                coursesAsync: filteredCoursesAsync,
                signedIn: isSignedIn,
              ),
            ),
            const SliverToBoxAdapter(child: SizedBox(height: 28)),
          ],
        ),
      ),
    );
  }

  List<CourseLearning> _applyFilter(
    List<CourseLearning> courses,
    _LifeCoursesFilter filter,
  ) {
    return switch (filter) {
      _LifeCoursesFilter.all => courses,
      _LifeCoursesFilter.inProgress =>
        courses.where((c) => c.isEnrolled).toList(),
      _LifeCoursesFilter.open => courses.where((c) => c.canEnroll).toList(),
    };
  }

  CourseLearning? _findContinueCourse(List<CourseLearning> courses) {
    for (final course in courses) {
      if (course.isLearning) {
        return course;
      }
    }
    for (final course in courses) {
      if (course.isEnrolled) {
        return course;
      }
    }
    return null;
  }

  void _goBack(BuildContext context) {
    if (context.canPop()) {
      context.pop();
      return;
    }
    context.goNamed(AppRouteNames.life);
  }
}

class _ContinueLearningHeroCard extends StatelessWidget {
  const _ContinueLearningHeroCard({
    required this.course,
    required this.onContinue,
  });

  final CourseLearning course;
  final VoidCallback onContinue;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final progress = course.lessonCount == 0
        ? 0.0
        : (course.myCompletedLessonCount / course.lessonCount).clamp(0.0, 1.0);
    final percent = (progress * 100).round();

    return Card(
      color: colorScheme.primaryContainer,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onContinue,
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(
                    Icons.auto_stories_outlined,
                    size: 18,
                    color: colorScheme.onPrimaryContainer,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      l10n.lifeCoursesContinueTitle,
                      style: theme.textTheme.labelLarge?.copyWith(
                        color: colorScheme.onPrimaryContainer,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  Text(
                    '$percent%',
                    style: theme.textTheme.titleMedium?.copyWith(
                      color: colorScheme.onPrimaryContainer,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                course.title,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: theme.textTheme.titleLarge?.copyWith(
                  color: colorScheme.onPrimaryContainer,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 12),
              ClipRRect(
                borderRadius: BorderRadius.circular(999),
                child: LinearProgressIndicator(
                  value: progress,
                  minHeight: 7,
                  backgroundColor: colorScheme.onPrimaryContainer.withValues(
                    alpha: 0.16,
                  ),
                  color: colorScheme.primary,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                l10n.courseProgressLabel(
                  course.myCompletedLessonCount,
                  course.lessonCount,
                ),
                style: theme.textTheme.bodySmall?.copyWith(
                  color: colorScheme.onPrimaryContainer.withValues(alpha: 0.82),
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 14),
              FilledButton.icon(
                onPressed: onContinue,
                icon: const Icon(Icons.play_arrow_rounded),
                label: Text(l10n.readingPlanContinueAction),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
