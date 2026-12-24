import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/app_formatters.dart';
import '../../../../shared/utils/session_retry.dart';
import '../../../../shared/widgets/app_button.dart';
import '../../../../shared/widgets/app_chip.dart';
import '../../../../shared/widgets/app_loading_state.dart';
import '../../application/reading_plan_progress.dart';
import '../../application/reading_plan_providers.dart';
import '../../domain/reading_plan.dart';
import 'reading_plan_assignment_card.dart';
import 'reading_plan_sheet_states.dart';

class ReadingPlanHistorySheet extends ConsumerWidget {
  const ReadingPlanHistorySheet({
    super.key,
    required this.assignmentId,
    required this.onRestart,
  });

  final String assignmentId;
  final ValueChanged<ReadingPlanAssignment> onRestart;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final detailAsync = ref.watch(
      readingPlanAssignmentDetailProvider(assignmentId),
    );

    return SafeArea(
      top: false,
      child: FractionallySizedBox(
        heightFactor: 0.85,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
          child: detailAsync.when(
            loading: () => const AppLoadingState(),
            error: (error, stackTrace) => ReadingPlanSheetErrorState(
              onRetry: () => retryAfterSessionError(
                ref,
                readingPlanAssignmentDetailProvider(assignmentId),
              ),
            ),
            data: (detail) => _HistoryContent(
              detail: detail,
              progress: ref.watch(
                readingPlanProgressProvider(detail.assignment),
              ),
              onRestart: () => onRestart(detail.assignment),
            ),
          ),
        ),
      ),
    );
  }
}

class _HistoryContent extends StatelessWidget {
  const _HistoryContent({
    required this.detail,
    required this.progress,
    required this.onRestart,
  });

  final ReadingPlanAssignmentDetail detail;
  final ReadingPlanEffectiveProgress progress;
  final VoidCallback onRestart;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final assignment = detail.assignment;
    return CustomScrollView(
      slivers: [
        SliverToBoxAdapter(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 36,
                  height: 4,
                  margin: const EdgeInsets.only(bottom: 16),
                  decoration: BoxDecoration(
                    color: Theme.of(context).colorScheme.outlineVariant,
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),
              Text(
                assignment.planTitle,
                style: Theme.of(context).textTheme.headlineSmall
                    ?.copyWith(fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  AppChip(
                    label: readingPlanStatusLabel(l10n, assignment.status),
                    selected: assignment.isCompleted,
                  ),
                  AppChip(
                    label: l10n.readingPlanProgressLabel(
                      progress.completedCount,
                      assignment.planDurationDays,
                    ),
                  ),
                  if (assignment.endedAt != null)
                    AppChip(
                      label: l10n.readingPlanEndedOn(
                        formatDateOnly(context, assignment.endedAt!.toLocal()),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 16),
            ],
          ),
        ),
        if (detail.days.isEmpty)
          SliverToBoxAdapter(
            child: ReadingPlanSheetEmptyState(
              message: l10n.readingPlanNoDaysBody,
            ),
          )
        else
          SliverList(
            delegate: SliverChildBuilderDelegate((context, index) {
              final day = detail.days[index];
              return Padding(
                padding: EdgeInsets.only(
                  bottom: index == detail.days.length - 1 ? 0 : 8,
                ),
                child: _HistoryDay(
                  day: day,
                  completed: progress.isDayCompleted(day.id),
                  note: assignment.progressForDay(day.id)?.note ?? '',
                ),
              );
            }, childCount: detail.days.length),
          ),
        if (detail.canRestart) ...[
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.only(top: 12),
              child: AppButton(
                label: l10n.readingPlanRestartAction,
                icon: Icons.replay_rounded,
                variant: AppButtonVariant.filled,
                expanded: true,
                onPressed: onRestart,
              ),
            ),
          ),
        ],
        const SliverToBoxAdapter(child: SizedBox(height: 4)),
      ],
    );
  }
}

class _HistoryDay extends StatelessWidget {
  const _HistoryDay({
    required this.day,
    required this.completed,
    required this.note,
  });

  final ReadingPlanDay day;
  final bool completed;
  final String note;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final referenceText = day.references
        .map((reference) => reference.displayLabel)
        .join(' · ');
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    day.title.trim().isEmpty
                        ? l10n.readingPlanDayLabel(day.dayNumber)
                        : day.title,
                    style: Theme.of(context).textTheme.titleSmall
                        ?.copyWith(fontWeight: FontWeight.w700),
                  ),
                ),
                if (completed) const Icon(Icons.check_circle_rounded, size: 20),
              ],
            ),
            if (referenceText.isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(referenceText),
            ],
            if (note.trim().isNotEmpty) ...[
              const SizedBox(height: 10),
              Text(
                '${l10n.readingPlanNoteLabel}: $note',
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
          ],
        ),
      ),
    );
  }
}
