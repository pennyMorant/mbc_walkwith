import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../l10n/app_localizations.dart';
import '../../../../shared/widgets/app_button.dart';
import '../../../../shared/widgets/app_chip.dart';
import '../../data/reading_plan_checkin_queue.dart';
import '../../data/reading_plan_repository.dart';
import '../../domain/reading_plan.dart';
import '../../domain/reading_plan_session.dart';
import 'reading_plan_day_card.dart';
import 'reading_plan_sheet_states.dart';

class ReadingPlanDetailSheet extends ConsumerStatefulWidget {
  const ReadingPlanDetailSheet({
    super.key,
    required this.plan,
    required this.onOpenReference,
    this.onOpenSession,
  });

  final ReadingPlan plan;
  final ValueChanged<ScriptureReference> onOpenReference;
  final ValueChanged<ReadingPlanSessionContext>? onOpenSession;

  @override
  ConsumerState<ReadingPlanDetailSheet> createState() {
    return _ReadingPlanDetailSheetState();
  }
}

class _ReadingPlanDetailSheetState
    extends ConsumerState<ReadingPlanDetailSheet> {
  String? _busyDayId;
  bool _starting = false;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final colorScheme = Theme.of(context).colorScheme;
    final daysAsync = ref.watch(readingPlanDaysProvider(widget.plan.id));
    final assignmentsAsync = ref.watch(activeReadingPlanAssignmentsProvider);
    final checkinQueue = ref.watch(readingPlanCheckinQueueProvider);
    final assignment = assignmentForPlan(
      assignmentsAsync.value ?? const <ReadingPlanAssignment>[],
      widget.plan.id,
    );
    final contentSliver = assignmentsAsync.isLoading
        ? _stateSliver(const CircularProgressIndicator())
        : assignmentsAsync.hasError
        ? _stateSliver(
            ReadingPlanSheetErrorState(
              onRetry: () =>
                  ref.invalidate(activeReadingPlanAssignmentsProvider),
            ),
          )
        : daysAsync.when(
            loading: () => _stateSliver(const CircularProgressIndicator()),
            error: (error, stackTrace) => _stateSliver(
              ReadingPlanSheetErrorState(
                onRetry: () {
                  ref.invalidate(readingPlanDaysProvider(widget.plan.id));
                },
              ),
            ),
            data: (days) => days.isEmpty
                ? _stateSliver(
                    ReadingPlanSheetEmptyState(
                      message: l10n.readingPlanNoDaysBody,
                    ),
                  )
                : SliverList(
                    delegate: SliverChildBuilderDelegate((context, index) {
                      final day = days[index];
                      final progress = assignment?.progressForDay(day.id);
                      final isQueuedCompleted =
                          assignment != null &&
                          checkinQueue.isDayPendingCompleted(
                            assignment.id,
                            day.id,
                          );
                      final completed =
                          (progress?.isCompleted ?? false) || isQueuedCompleted;
                      return Padding(
                        padding: EdgeInsets.only(
                          bottom: index == days.length - 1 ? 0 : 10,
                        ),
                        child: ReadingPlanDayCard(
                          day: day,
                          completed: completed,
                          busy: _busyDayId == day.id,
                          canComplete: assignment?.isInProgress ?? false,
                          onRead: day.references.isEmpty
                              ? null
                              : () => _openDay(
                                  day: day,
                                  assignment: assignment,
                                  completed: completed,
                                ),
                          onComplete: !(assignment?.isInProgress ?? false)
                              ? null
                              : () => _completeDay(assignment!, day),
                        ),
                      );
                    }, childCount: days.length),
                  ),
          );

    return SafeArea(
      top: false,
      child: FractionallySizedBox(
        heightFactor: 0.85,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
          child: CustomScrollView(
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
                          color: colorScheme.outlineVariant,
                          borderRadius: BorderRadius.circular(2),
                        ),
                      ),
                    ),
                    Text(
                      widget.plan.title,
                      style: Theme.of(context).textTheme.headlineSmall
                          ?.copyWith(fontWeight: FontWeight.w800),
                    ),
                    if (widget.plan.description.trim().isNotEmpty) ...[
                      const SizedBox(height: 8),
                      Text(
                        widget.plan.description,
                        style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                          color: colorScheme.onSurfaceVariant,
                          height: 1.35,
                        ),
                      ),
                    ],
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        AppChip(
                          icon: Icons.calendar_month_outlined,
                          label: l10n.readingPlanDaysLabel(
                            widget.plan.durationDays,
                          ),
                          selected: true,
                        ),
                        if (assignment != null)
                          AppChip(
                            icon: Icons.done_all_outlined,
                            label: l10n.readingPlanProgressLabel(
                              assignment.completedCount,
                              widget.plan.durationDays,
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 14),
                    if (!assignmentsAsync.isLoading &&
                        !assignmentsAsync.hasError &&
                        assignment == null)
                      AppButton(
                        label: l10n.readingPlanStartAction,
                        icon: Icons.playlist_add_check_circle_outlined,
                        variant: AppButtonVariant.filled,
                        loading: _starting,
                        onPressed: _startPlan,
                      ),
                    const SizedBox(height: 12),
                  ],
                ),
              ),
              contentSliver,
            ],
          ),
        ),
      ),
    );
  }

  void _openDay({
    required ReadingPlanDay day,
    required ReadingPlanAssignment? assignment,
    required bool completed,
  }) {
    final onOpenSession = widget.onOpenSession;
    if (onOpenSession != null && day.references.isNotEmpty) {
      onOpenSession(
        ReadingPlanSessionContext(
          planId: widget.plan.id,
          planTitle: widget.plan.title,
          assignmentId: assignment?.id,
          dayId: day.id,
          dayNumber: day.dayNumber,
          dayTitle: day.title,
          references: day.references,
          currentIndex: 0,
          isDayCompleted: completed,
        ),
      );
      return;
    }
    widget.onOpenReference(day.references.first);
  }

  Widget _stateSliver(Widget state) {
    return SliverFillRemaining(
      hasScrollBody: false,
      child: Center(child: state),
    );
  }

  Future<void> _startPlan() async {
    setState(() => _starting = true);
    try {
      final identity = await readReadingPlanIdentityForAction(ref);
      await ref
          .read(readingPlanRepositoryProvider)
          .selfAssign(widget.plan.id, identity);
      invalidateReadingPlanAssignmentProviders(ref);
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(AppLocalizations.of(context)!.readingPlanActionError),
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _starting = false);
      }
    }
  }

  Future<void> _completeDay(
    ReadingPlanAssignment assignment,
    ReadingPlanDay day,
  ) async {
    setState(() => _busyDayId = day.id);
    final queue = ref.read(readingPlanCheckinQueueProvider);
    try {
      final identity = await readReadingPlanIdentityForAction(ref);
      await ref
          .read(readingPlanRepositoryProvider)
          .updateDayProgress(
            assignmentId: assignment.id,
            dayId: day.id,
            status: 'completed',
            identity: identity,
          );
      await queue.remove(assignment.id, day.id);
      invalidateReadingPlanAssignmentProviders(ref);
    } catch (_) {
      await queue.enqueue(assignmentId: assignment.id, dayId: day.id);
      if (mounted) {
        setState(() {});
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              AppLocalizations.of(context)!.readingPlanCheckinQueuedMessage,
            ),
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _busyDayId = null);
      }
    }
  }
}
