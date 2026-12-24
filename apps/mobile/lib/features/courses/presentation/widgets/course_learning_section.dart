import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/app_routes.dart';
import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/life_action_error_message.dart';
import '../../../../shared/utils/session_retry.dart';
import '../../../../shared/widgets/app_skeleton.dart';
import '../../../../shared/widgets/life_empty_tab_card.dart';
import '../../application/course_actions.dart';
import '../../application/course_providers.dart';
import '../../domain/course_learning.dart';
import 'course_learning_card.dart';

class CourseLearningSection extends ConsumerStatefulWidget {
  const CourseLearningSection({
    super.key,
    required this.coursesAsync,
    required this.signedIn,
  });

  final AsyncValue<List<CourseLearning>> coursesAsync;

  /// Whether a member is signed in, which only enables the enroll button;
  /// [CourseActions] resolves the member when it runs.
  final bool signedIn;

  @override
  ConsumerState<CourseLearningSection> createState() =>
      _CourseLearningSectionState();
}

class _CourseLearningSectionState extends ConsumerState<CourseLearningSection> {
  String? _submittingCourseId;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    if (widget.coursesAsync.isLoading) {
      return const AppSkeletonCardList(
        itemCount: 2,
        padding: EdgeInsets.fromLTRB(20, 0, 20, 16),
      );
    }
    if (widget.coursesAsync.hasError) {
      return LifeEmptyTabCard(
        title: l10n.coursesTitle,
        body: l10n.lifeSectionLoadError,
        action: TextButton.icon(
          onPressed: () => retryAfterSessionError(ref, coursesProvider),
          icon: const Icon(Icons.refresh),
          label: Text(l10n.retryAction),
        ),
      );
    }

    final courses = widget.coursesAsync.value ?? const <CourseLearning>[];
    if (courses.isEmpty) {
      return LifeEmptyTabCard(
        title: l10n.coursesTitle,
        body: l10n.coursesEmptyBody,
      );
    }
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
      child: Column(
        children: [
          for (final course in courses) ...[
            CourseLearningCard(
              course: course,
              isSubmitting: _submittingCourseId == course.id,
              onEnroll: widget.signedIn ? () => _enroll(course) : null,
              onOpen: () => context.pushNamed(
                AppRouteNames.courseDetail,
                pathParameters: {'courseId': course.id},
              ),
            ),
            const SizedBox(height: 8),
          ],
        ],
      ),
    );
  }

  Future<void> _enroll(CourseLearning course) async {
    if (_submittingCourseId != null) {
      return;
    }
    setState(() => _submittingCourseId = course.id);
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await ref.read(courseActionsProvider).enroll(course.id);
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            AppLocalizations.of(context)!.courseEnrollmentSubmitSuccess,
          ),
        ),
      );
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'enrolling in a course',
      );
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            lifeActionErrorMessage(
              error,
              fallback: AppLocalizations.of(context)!.lifeActionError,
              signInRequired: AppLocalizations.of(context)!
                  .courseSignInToEnrollBody,
            ),
          ),
        ),
      );
    } finally {
      if (mounted) {
        setState(() => _submittingCourseId = null);
      }
    }
  }
}
