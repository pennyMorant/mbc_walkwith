import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/app_formatters.dart';
import '../../../shared/widgets/app_button.dart';
import '../../../shared/widgets/app_chip.dart';
import '../../../shared/widgets/app_error_state.dart';
import '../../../shared/widgets/app_loading_state.dart';
import '../../../shared/widgets/app_refresh_indicator.dart';
import '../../../shared/widgets/content_load_error_view.dart';
import '../../../shared/widgets/member_sign_in_card.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../../../shared/widgets/session_restore_error_view.dart';
import '../application/serving_actions.dart';
import '../application/serving_providers.dart';
import '../domain/serving_assignment.dart';
import '../domain/serving_check_in.dart';
import 'serving_action_error_message.dart';
import 'serving_presenters.dart';
import 'widgets/serving_assignment_card.dart';

class ServingAssignmentDetailPage extends ConsumerStatefulWidget {
  const ServingAssignmentDetailPage({super.key, required this.assignmentId});

  final String assignmentId;

  @override
  ConsumerState<ServingAssignmentDetailPage> createState() =>
      _ServingAssignmentDetailPageState();
}

/// The request this page is waiting on; one at a time.
enum _PendingAction { confirm, leave, checkIn }

class _ServingAssignmentDetailPageState
    extends ConsumerState<ServingAssignmentDetailPage> {
  _PendingAction? _pendingAction;

  @override
  Widget build(BuildContext context) {
    // Only chooses guest or member views; serving actions resolve the member.
    final memberAsync = ref.watch(currentMemberProvider);
    return Scaffold(
      appBar: SecondaryAppBar(title: '', onBack: () => _goBack(context)),
      body: memberAsync.when(
        loading: () => const AppLoadingState(),
        error: (error, stackTrace) => const SessionRestoreErrorView(),
        data: (member) {
          if (member == null) {
            return ListView(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 28),
              children: [
                MemberSignInCard(
                  onSignIn: () => context.goNamed(AppRouteNames.mine),
                ),
              ],
            );
          }
          // Kept through a refresh that fails, never another account's.
          final account = ref.watch(localAccountKeyProvider);
          final assignmentAsync = ref
              .watch(servingAssignmentByIdProvider(widget.assignmentId))
              .memberStateFor(account);
          final checkInsAsync = ref
              .watch(servingCheckInsProvider)
              .memberStateFor(account);
          return assignmentAsync.when(
            loading: () => const AppLoadingState(),
            // The assignment is read from the schedule list, so retry
            // reloads the list; reloading the assignment alone would await
            // the same failed list again.
            error: (error, stackTrace) => ContentLoadErrorView(
              onRetry: () => ref.invalidate(servingAssignmentsProvider),
            ),
            data: (assignment) => assignment == null
                ? _ServingAssignmentUnavailable(
                    onReload: () => ref.invalidate(servingAssignmentsProvider),
                  )
                : checkInsAsync.when(
                    loading: () => const AppLoadingState(),
                    error: (error, stackTrace) => ContentLoadErrorView(
                      onRetry: () => ref.invalidate(servingCheckInsProvider),
                    ),
                    data: (checkIns) => _buildContent(
                      assignment,
                      _checkInForAssignment(checkIns, assignment.id),
                    ),
                  ),
          );
        },
      ),
    );
  }

  Widget _buildContent(ServingAssignment assignment, ServingCheckIn? checkIn) {
    return AppRefreshIndicator(
      showsContent: true,
      onRefresh: () async {
        await Future.wait([
          ref.refresh(servingAssignmentsProvider.future),
          ref.refresh(servingCheckInsProvider.future),
        ]);
      },
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 28),
        children: [
          ServingAssignmentCard(
            assignment: assignment,
            pendingAction: switch (_pendingAction) {
              _PendingAction.confirm =>
                ServingAssignmentCardPendingAction.confirm,
              _PendingAction.leave =>
                ServingAssignmentCardPendingAction.requestLeave,
              _PendingAction.checkIn =>
                ServingAssignmentCardPendingAction.external,
              null => null,
            },
            onConfirm: () => _updateAssignment(assignment, confirm: true),
            onLeave: () => _updateAssignment(assignment, confirm: false),
          ),
          const SizedBox(height: 12),
          _ServingCheckInCard(
            assignment: assignment,
            checkIn: checkIn,
            isSubmitting: _pendingAction == _PendingAction.checkIn,
            onCheckIn: () => _checkIn(assignment),
          ),
          if (assignment.note.isNotEmpty) ...[
            const SizedBox(height: 12),
            _ServingTextCard(
              title: AppLocalizations.of(context)!.servingAssignmentNoteTitle,
              body: assignment.note,
            ),
          ],
          if (assignment.responseNote.isNotEmpty) ...[
            const SizedBox(height: 12),
            _ServingTextCard(
              title: AppLocalizations.of(context)!.servingResponseNoteTitle,
              body: assignment.responseNote,
            ),
          ],
        ],
      ),
    );
  }

  Future<void> _updateAssignment(
    ServingAssignment assignment, {
    required bool confirm,
  }) async {
    if (_pendingAction != null) {
      return;
    }
    final l10n = AppLocalizations.of(context)!;
    setState(
      () => _pendingAction = confirm
          ? _PendingAction.confirm
          : _PendingAction.leave,
    );
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      final actions = ref.read(servingActionsProvider);
      if (confirm) {
        await actions.confirm(assignment.id);
      } else {
        await actions.requestLeave(assignment.id);
      }
      _showSuccess(
        confirm ? l10n.servingConfirmSuccess : l10n.servingLeaveSuccess,
      );
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: confirm
            ? 'confirming a serving assignment'
            : 'requesting leave from a serving assignment',
      );
      _showError(error);
    } finally {
      if (mounted) {
        setState(() => _pendingAction = null);
      }
    }
  }

  Future<void> _checkIn(ServingAssignment assignment) async {
    if (_pendingAction != null) {
      return;
    }
    final successMessage = AppLocalizations.of(context)!.servingCheckInSuccess;
    setState(() => _pendingAction = _PendingAction.checkIn);
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await ref.read(servingActionsProvider).checkIn(assignment.id);
      _showSuccess(successMessage);
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'checking in to a serving assignment',
      );
      _showError(error);
    } finally {
      if (mounted) {
        setState(() => _pendingAction = null);
      }
    }
  }

  void _showSuccess(String message) {
    if (mounted) {
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(message)));
    }
  }

  void _showError(Object error) {
    if (mounted) {
      final message = servingActionErrorMessage(
        AppLocalizations.of(context)!,
        error,
      );
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(message)));
    }
  }

  void _goBack(BuildContext context) {
    if (context.canPop()) {
      context.pop();
      return;
    }
    context.goNamed(AppRouteNames.myServing);
  }
}

class _ServingCheckInCard extends StatelessWidget {
  const _ServingCheckInCard({
    required this.assignment,
    required this.checkIn,
    required this.isSubmitting,
    required this.onCheckIn,
  });

  final ServingAssignment assignment;
  final ServingCheckIn? checkIn;
  final bool isSubmitting;
  final VoidCallback onCheckIn;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final current = checkIn;
    final canCheckIn =
        assignment.canCheckIn && (current?.canMemberCheckIn ?? true);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    l10n.servingCheckInTitle,
                    style: Theme.of(context).textTheme.titleSmall
                        ?.copyWith(fontWeight: FontWeight.w800),
                  ),
                ),
                if (current != null)
                  AppChip(
                    label: servingCheckInStatusLabel(l10n, current.status),
                    selected: current.isCheckedIn,
                    variant: AppChipVariant.filled,
                  ),
              ],
            ),
            const SizedBox(height: 10),
            Text(
              current?.checkedInAt == null
                  ? l10n.servingCheckInNotRecorded
                  : formatDateTime(context, current!.checkedInAt!.toLocal()),
            ),
            if (canCheckIn) ...[
              const SizedBox(height: 14),
              AppButton(
                label: l10n.servingCheckInAction,
                icon: Icons.how_to_reg_outlined,
                variant: AppButtonVariant.filled,
                loading: isSubmitting,
                onPressed: onCheckIn,
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// The member's schedule no longer has this assignment; reload checks the
/// latest schedule.
class _ServingAssignmentUnavailable extends StatelessWidget {
  const _ServingAssignmentUnavailable({required this.onReload});

  final VoidCallback onReload;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return AppErrorState(
      icon: Icons.event_busy_outlined,
      title: l10n.servingAssignmentUnavailableTitle,
      body: l10n.servingAssignmentUnavailableBody,
      retryLabel: l10n.retryAction,
      onRetry: onReload,
    );
  }
}

class _ServingTextCard extends StatelessWidget {
  const _ServingTextCard({required this.title, required this.body});

  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title,
              style: Theme.of(context).textTheme.titleSmall
                  ?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 8),
            Text(body),
          ],
        ),
      ),
    );
  }
}

ServingCheckIn? _checkInForAssignment(
  List<ServingCheckIn> checkIns,
  String assignmentId,
) {
  for (final checkIn in checkIns) {
    if (checkIn.assignmentId == assignmentId) {
      return checkIn;
    }
  }
  return null;
}
