import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/life_action_error_message.dart';
import '../../../../shared/utils/session_retry.dart';
import '../../../../shared/widgets/app_skeleton.dart';
import '../../../../shared/widgets/life_empty_tab_card.dart';
import '../../application/serving_actions.dart';
import '../../data/serving_repository.dart';
import '../../domain/serving_assignment.dart';
import 'serving_assignment_card.dart';

class ServingAssignmentSection extends ConsumerStatefulWidget {
  const ServingAssignmentSection({
    super.key,
    required this.assignmentsAsync,
    this.onOpen,
  });

  final AsyncValue<List<ServingAssignment>> assignmentsAsync;
  final ValueChanged<ServingAssignment>? onOpen;

  @override
  ConsumerState<ServingAssignmentSection> createState() =>
      _ServingAssignmentSectionState();
}

class _ServingAssignmentSectionState
    extends ConsumerState<ServingAssignmentSection> {
  ({String assignmentId, ServingAssignmentCardPendingAction action})?
  _submittingAssignment;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    if (widget.assignmentsAsync.isLoading) {
      return const AppSkeletonCardList(
        itemCount: 2,
        padding: EdgeInsets.fromLTRB(20, 0, 20, 16),
      );
    }
    if (widget.assignmentsAsync.hasError) {
      return LifeEmptyTabCard(
        title: l10n.servingTitle,
        body: l10n.lifeSectionLoadError,
        action: TextButton.icon(
          onPressed: () =>
              retryAfterSessionError(ref, servingAssignmentsProvider),
          icon: const Icon(Icons.refresh),
          label: Text(l10n.retryAction),
        ),
      );
    }

    final assignments =
        widget.assignmentsAsync.value ?? const <ServingAssignment>[];
    if (assignments.isEmpty) {
      return LifeEmptyTabCard(
        title: l10n.servingTitle,
        body: l10n.servingEmptyBody,
      );
    }
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
      child: Column(
        children: [
          for (final assignment in assignments) ...[
            ServingAssignmentCard(
              assignment: assignment,
              pendingAction:
                  _submittingAssignment?.assignmentId == assignment.id
                  ? _submittingAssignment?.action
                  : null,
              onConfirm: () => _submit(assignment, confirm: true),
              onLeave: () => _submit(assignment, confirm: false),
              onOpen: widget.onOpen == null
                  ? null
                  : () => widget.onOpen!(assignment),
            ),
            const SizedBox(height: 8),
          ],
        ],
      ),
    );
  }

  Future<void> _submit(
    ServingAssignment assignment, {
    required bool confirm,
  }) async {
    if (_submittingAssignment != null) {
      return;
    }
    setState(
      () => _submittingAssignment = (
        assignmentId: assignment.id,
        action: confirm
            ? ServingAssignmentCardPendingAction.confirm
            : ServingAssignmentCardPendingAction.requestLeave,
      ),
    );
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      final actions = ref.read(servingActionsProvider);
      if (confirm) {
        await actions.confirm(assignment.id);
      } else {
        await actions.requestLeave(assignment.id);
      }
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            confirm
                ? AppLocalizations.of(context)!.servingConfirmSuccess
                : AppLocalizations.of(context)!.servingLeaveSuccess,
          ),
        ),
      );
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: confirm
            ? 'confirming a serving assignment'
            : 'requesting leave from a serving assignment',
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
                  .servingSignInRequired,
            ),
          ),
        ),
      );
    } finally {
      if (mounted) {
        setState(() => _submittingAssignment = null);
      }
    }
  }
}
