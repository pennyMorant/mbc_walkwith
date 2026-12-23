import 'package:flutter/material.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_chip.dart';
import '../../../../theme/app_colors.dart';
import '../../domain/course_learning.dart';

class CourseLearningCard extends StatelessWidget {
  const CourseLearningCard({
    super.key,
    required this.course,
    required this.isSubmitting,
    required this.onEnroll,
    this.onOpen,
  });

  final CourseLearning course;
  final bool isSubmitting;
  final VoidCallback? onEnroll;
  final VoidCallback? onOpen;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final capacityLabel = course.capacity == null
        ? l10n.courseCapacityOpen
        : l10n.courseCapacityLabel(course.enrolledCount, course.capacity!);
    final statusLabel = _statusLabel(l10n, course);
    final progressValue = course.lessonCount == 0
        ? 0.0
        : (course.myCompletedLessonCount / course.lessonCount).clamp(0.0, 1.0);

    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onOpen,
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      color: colorScheme.secondaryContainer,
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Icon(
                      Icons.school_outlined,
                      color: colorScheme.onSecondaryContainer,
                      size: 22,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          course.title,
                          style: theme.textTheme.titleMedium?.copyWith(
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        if (course.teacherName.isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 2),
                            child: Text(
                              course.teacherName,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: theme.textTheme.bodySmall?.copyWith(
                                color: colorScheme.onSurfaceVariant,
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  AppChip(label: statusLabel, selected: course.isEnrolled),
                ],
              ),
              if (course.description.isNotEmpty) ...[
                const SizedBox(height: 10),
                Text(
                  course.description,
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: colorScheme.onSurfaceVariant,
                  ),
                ),
              ],
              const SizedBox(height: 12),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 12,
                ),
                decoration: BoxDecoration(
                  color: colorScheme.insetSurfaceColor,
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Wrap(
                  spacing: 14,
                  runSpacing: 8,
                  children: [
                    if (course.scheduleText.isNotEmpty)
                      _CourseMeta(
                        icon: Icons.schedule_outlined,
                        label: course.scheduleText,
                      ),
                    if (course.location.isNotEmpty)
                      _CourseMeta(
                        icon: Icons.place_outlined,
                        label: course.location,
                      ),
                    _CourseMeta(
                      icon: Icons.menu_book_outlined,
                      label: l10n.courseLessonCount(course.lessonCount),
                    ),
                    _CourseMeta(
                      icon: Icons.people_outline,
                      label: capacityLabel,
                    ),
                  ],
                ),
              ),
              if (course.isEnrolled) ...[
                const SizedBox(height: 12),
                ClipRRect(
                  borderRadius: BorderRadius.circular(999),
                  child: LinearProgressIndicator(
                    value: progressValue,
                    minHeight: 6,
                    backgroundColor: colorScheme.insetSurfaceColor,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  l10n.courseProgressLabel(
                    course.myCompletedLessonCount,
                    course.lessonCount,
                  ),
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: colorScheme.onSurfaceVariant,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
              const SizedBox(height: 14),
              Align(
                alignment: Alignment.centerRight,
                child: FilledButton.icon(
                  onPressed: course.canEnroll && !isSubmitting
                      ? onEnroll
                      : null,
                  icon: isSubmitting
                      ? const SizedBox.square(
                          dimension: 16,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.school_outlined),
                  label: Text(_actionLabel(l10n)),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  String _actionLabel(AppLocalizations l10n) {
    return switch (course.myEnrollmentStatus) {
      null => l10n.courseEnrollAction,
      CourseEnrollmentStatus.submitted => l10n.courseSubmittedAction,
      CourseEnrollmentStatus.enrolled => l10n.courseEnrolledAction,
      CourseEnrollmentStatus.waitlisted => l10n.courseWaitlistedAction,
      CourseEnrollmentStatus.cancelled =>
        course.canEnroll ? l10n.courseEnrollAction : l10n.courseCancelledAction,
      CourseEnrollmentStatus.completed => l10n.courseCompletedAction,
    };
  }
}

class _CourseMeta extends StatelessWidget {
  const _CourseMeta({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 16, color: colorScheme.onSurfaceVariant),
        const SizedBox(width: 6),
        Flexible(
          child: Text(
            label,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              color: colorScheme.onSurface,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ],
    );
  }
}

String _statusLabel(AppLocalizations l10n, CourseLearning course) {
  return switch (course.status) {
    CourseStatus.draft => l10n.courseStatusDraft,
    CourseStatus.closed => l10n.courseStatusClosed,
    CourseStatus.inProgress => l10n.courseStatusInProgress,
    CourseStatus.open => l10n.courseStatusOpen,
    CourseStatus.completed => l10n.courseStatusCompleted,
    CourseStatus.archived => l10n.courseStatusArchived,
  };
}
