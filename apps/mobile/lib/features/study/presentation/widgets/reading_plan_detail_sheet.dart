import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../../core/identity/local_account_key.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/session_retry.dart';
import '../../application/reading_plan_actions.dart';
import '../../data/reading_plan_repository.dart';
import '../../domain/reading_plan.dart';
import '../../domain/reading_plan_session.dart';
import '../reading_plan_action_error_message.dart';
import 'reading_plan_day_card.dart';
import 'reading_plan_detail_header.dart';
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
    final daysAsync = ref.watch(readingPlanDaysProvider(widget.plan.id));
    final assignmentsAsync = ref.watch(activeReadingPlanAssignmentsProvider);
    // Rebuild once the current account is known so queued days show.
    ref.watch(localAccountKeyProvider);
    final actions = ref.read(readingPlanActionsProvider);
    final assignment = assignmentForPlan(
      assignmentsAsync.value ?? const <ReadingPlanAssignment>[],
      widget.plan.id,
    );
    final contentSliver = assignmentsAsync.isLoading
        ? _stateSliver(const CircularProgressIndicator())
        : assignmentsAsync.hasError
        ? _stateSliver(
            ReadingPlanSheetErrorState(
              onRetry: () => retryAfterSessionError(
                ref,
                activeReadingPlanAssignmentsProvider,
              ),
            ),
          )
        : daysAsync.when(
            loading: () => _stateSliver(const CircularProgressIndicator()),
            error: (error, stackTrace) => _stateSliver(
              ReadingPlanSheetErrorState(
                onRetry: () => retryAfterSessionError(
                  ref,
                  readingPlanDaysProvider(widget.plan.id),
                ),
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
                          actions.isDayQueued(
                            assignmentId: assignment.id,
                            dayId: day.id,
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
                child: ReadingPlanDetailHeader(
                  plan: widget.plan,
                  assignment: assignment,
                  showStartAction:
                      !assignmentsAsync.isLoading &&
                      !assignmentsAsync.hasError &&
                      assignment == null,
                  starting: _starting,
                  onStart: _startPlan,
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
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await ref.read(readingPlanActionsProvider).start(widget.plan.id);
    } catch (error, stack) {
      _showActionError(errorReporter, error, stack);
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
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      final result = await ref
          .read(readingPlanActionsProvider)
          .completeDay(assignmentId: assignment.id, dayId: day.id);
      if (result == ReadingPlanDayCheckin.queued && mounted) {
        setState(() {});
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              AppLocalizations.of(context)!.readingPlanCheckinQueuedMessage,
            ),
          ),
        );
      }
    } catch (error, stack) {
      _showActionError(errorReporter, error, stack);
    } finally {
      if (mounted) {
        setState(() => _busyDayId = null);
      }
    }
  }

  /// Also reports a failure that is not the backend's answer or the network.
  void _showActionError(
    AppErrorReporter errorReporter,
    Object error,
    StackTrace stack,
  ) {
    errorReporter.reportUnlessExpected(
      error,
      stack,
      context: 'changing a reading plan',
    );
    if (!mounted) return;
    final l10n = AppLocalizations.of(context)!;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(readingPlanActionErrorMessage(l10n, error))),
    );
  }
}
