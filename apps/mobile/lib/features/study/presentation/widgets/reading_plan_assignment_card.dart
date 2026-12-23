import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/app_formatters.dart';
import '../../../../shared/widgets/app_chip.dart';
import '../../application/reading_plan_progress.dart';
import '../../domain/reading_plan.dart';

class ReadingPlanAssignmentCard extends ConsumerWidget {
  const ReadingPlanAssignmentCard({
    super.key,
    required this.assignment,
    required this.onTap,
    this.busy = false,
    this.onPause,
    this.onResume,
    this.onAbandon,
  });

  final ReadingPlanAssignment assignment;
  final VoidCallback onTap;
  final bool busy;
  final VoidCallback? onPause;
  final VoidCallback? onResume;
  final VoidCallback? onAbandon;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    final progress = ref.watch(readingPlanProgressProvider(assignment));
    // An instant: shown on the member's own calendar day.
    final eventDate = (assignment.endedAt ?? assignment.startedAt)?.toLocal();

    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: busy ? null : onTap,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Text(
                      assignment.planTitle,
                      style: Theme.of(context).textTheme.titleMedium
                          ?.copyWith(fontWeight: FontWeight.w700),
                    ),
                  ),
                  if (busy)
                    const Padding(
                      padding: EdgeInsets.all(12),
                      child: SizedBox.square(
                        dimension: 20,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      ),
                    )
                  else if (onPause != null ||
                      onResume != null ||
                      onAbandon != null)
                    PopupMenuButton<_AssignmentAction>(
                      tooltip: MaterialLocalizations.of(context)
                          .showMenuTooltip,
                      onSelected: (action) {
                        switch (action) {
                          case _AssignmentAction.pause:
                            onPause?.call();
                            return;
                          case _AssignmentAction.resume:
                            onResume?.call();
                            return;
                          case _AssignmentAction.abandon:
                            onAbandon?.call();
                            return;
                        }
                      },
                      itemBuilder: (context) => [
                        if (onPause != null)
                          PopupMenuItem(
                            value: _AssignmentAction.pause,
                            child: Text(l10n.readingPlanPauseAction),
                          ),
                        if (onResume != null)
                          PopupMenuItem(
                            value: _AssignmentAction.resume,
                            child: Text(l10n.readingPlanResumeAction),
                          ),
                        if (onAbandon != null)
                          PopupMenuItem(
                            value: _AssignmentAction.abandon,
                            child: Text(l10n.readingPlanAbandonAction),
                          ),
                      ],
                    ),
                ],
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  AppChip(
                    label: readingPlanStatusLabel(l10n, assignment.status),
                    selected:
                        assignment.status ==
                            ReadingPlanAssignmentStatus.active ||
                        assignment.isCompleted,
                  ),
                  if (assignment.attemptNumber > 1)
                    AppChip(
                      label: l10n.readingPlanAttemptLabel(
                        assignment.attemptNumber,
                      ),
                    ),
                  if (eventDate != null)
                    AppChip(
                      label: assignment.isHistory
                          ? l10n.readingPlanEndedOn(
                              formatDateOnly(context, eventDate),
                            )
                          : l10n.readingPlanStartedOn(
                              formatDateOnly(context, eventDate),
                            ),
                    ),
                ],
              ),
              const SizedBox(height: 14),
              LinearProgressIndicator(
                value: progress.fraction,
                minHeight: 6,
                borderRadius: BorderRadius.circular(3),
                backgroundColor: colorScheme.surfaceContainerHighest,
              ),
              const SizedBox(height: 8),
              Text(
                l10n.readingPlanProgressLabel(
                  progress.completedCount,
                  assignment.planDurationDays,
                ),
                style: Theme.of(context).textTheme.bodySmall
                    ?.copyWith(color: colorScheme.onSurfaceVariant),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

String readingPlanStatusLabel(
  AppLocalizations l10n,
  ReadingPlanAssignmentStatus status,
) {
  return switch (status) {
    ReadingPlanAssignmentStatus.notStarted => l10n.readingPlanNotStartedLabel,
    ReadingPlanAssignmentStatus.active => l10n.readingPlanActiveLabel,
    ReadingPlanAssignmentStatus.paused => l10n.readingPlanPausedLabel,
    ReadingPlanAssignmentStatus.completed => l10n.readingPlanCompletedLabel,
    ReadingPlanAssignmentStatus.abandoned => l10n.readingPlanAbandonedLabel,
  };
}

enum _AssignmentAction { pause, resume, abandon }
