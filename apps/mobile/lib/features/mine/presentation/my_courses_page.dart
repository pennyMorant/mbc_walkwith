import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/widgets/app_loading_state.dart';
import '../../../shared/widgets/app_refresh_indicator.dart';
import '../../../shared/widgets/church_life_load_error_view.dart';
import '../../../shared/widgets/md3_expressive.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../../../shared/widgets/session_restore_error_view.dart';
import '../../courses/application/course_providers.dart';
import '../../courses/domain/course_learning.dart';
import '../../courses/presentation/widgets/course_learning_card.dart';

class MyCoursesPage extends ConsumerWidget {
  const MyCoursesPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    // Only chooses the guest or member view.
    final memberAsync = ref.watch(currentMemberProvider);

    return Scaffold(
      appBar: SecondaryAppBar(
        title: l10n.courseMyCoursesTitle,
        onBack: () => _goBack(context),
      ),
      body: memberAsync.when(
        loading: () => const AppLoadingState(),
        error: (error, stackTrace) => const SessionRestoreErrorView(),
        data: (member) => member == null
            ? _GuestCoursesView(
                onSignIn: () =>
                    context.pushNamed(AppRouteNames.memberLoginEmail),
              )
            : _MyCoursesList(
                coursesAsync: ref
                    .watch(myCoursesProvider)
                    .memberStateFor(ref.watch(localAccountKeyProvider)),
              ),
      ),
    );
  }

  void _goBack(BuildContext context) {
    if (context.canPop()) {
      context.pop();
      return;
    }
    context.goNamed(AppRouteNames.mine);
  }
}

class _MyCoursesList extends ConsumerWidget {
  const _MyCoursesList({required this.coursesAsync});

  final AsyncValue<List<CourseLearning>> coursesAsync;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    return coursesAsync.when(
      loading: () => const AppLoadingState(),
      error: (error, stackTrace) => ChurchLifeLoadErrorView(
        onRetry: () => ref.invalidate(myCoursesProvider),
      ),
      data: (courses) => AppRefreshIndicator(
        showsContent: true,
        onRefresh: () => ref.refresh(myCoursesProvider.future),
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
          children: [
            if (courses.isEmpty)
              Md3ExpressiveEmptyCard(
                icon: Icons.school_outlined,
                title: l10n.courseMyCoursesTitle,
                body: l10n.courseMyCoursesEmptyBody,
                actionLabel: l10n.lifeTabCourses,
                badgeShape: Md3ExpressiveBadgeShape.squircle,
                onAction: () => context.pushNamed(AppRouteNames.lifeCourses),
              )
            else
              for (final course in courses) ...[
                CourseLearningCard(
                  course: course,
                  isSubmitting: false,
                  onEnroll: null,
                  onOpen: () => context.pushNamed(
                    AppRouteNames.courseDetail,
                    pathParameters: {'courseId': course.id},
                  ),
                ),
                const SizedBox(height: 8),
              ],
          ],
        ),
      ),
    );
  }
}

class _GuestCoursesView extends StatelessWidget {
  const _GuestCoursesView({required this.onSignIn});

  final VoidCallback onSignIn;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
      children: [
        Md3ExpressiveEmptyCard(
          icon: Icons.school_outlined,
          title: l10n.courseMyCoursesTitle,
          body: l10n.courseSignInToViewMineBody,
          actionLabel: l10n.memberSignInAction,
          actionIcon: Icons.login_rounded,
          badgeShape: Md3ExpressiveBadgeShape.squircle,
          onAction: onSignIn,
        ),
      ],
    );
  }
}
