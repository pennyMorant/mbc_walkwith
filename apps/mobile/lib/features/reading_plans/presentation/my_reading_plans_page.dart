import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/session_retry.dart';
import '../../../shared/widgets/app_bottom_sheet_scaffold.dart';
import '../../../shared/widgets/app_button.dart';
import '../../../shared/widgets/app_loading_state.dart';
import '../../../shared/widgets/app_refresh_indicator.dart';
import '../../../shared/widgets/md3_expressive.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../application/reading_plan_actions.dart';
import '../application/reading_plan_checkin_notice.dart';
import '../application/reading_plan_checkin_sync.dart';
import '../application/reading_plan_providers.dart';
import '../domain/reading_plan.dart';
import 'reading_plan_action_error_message.dart';
import 'reading_plan_navigation.dart';
import 'reading_plan_reader_route.dart';
import 'widgets/reading_plan_abandon_dialog.dart';
import 'widgets/reading_plan_assignment_card.dart';
import 'widgets/reading_plan_collection_states.dart';
import 'widgets/reading_plan_detail_sheet.dart';
import 'widgets/reading_plan_history_sheet.dart';
import 'widgets/reading_plan_reminder_card.dart';

class MyReadingPlansPage extends ConsumerStatefulWidget {
  const MyReadingPlansPage({super.key});

  @override
  ConsumerState<MyReadingPlansPage> createState() => _MyReadingPlansPageState();
}

class _MyReadingPlansPageState extends ConsumerState<MyReadingPlansPage> {
  static const _historyPageSize = 20;

  _ReadingPlanView _view = _ReadingPlanView.current;
  final Set<String> _busyAssignmentIds = {};
  String? _historyBaseKey;
  String? _historyNextCursor;
  List<ReadingPlanAssignment> _additionalHistory = const [];
  bool _isLoadingMoreHistory = false;
  bool _historyLoadMoreFailed = false;
  int _historyRequestSerial = 0;

  /// Taken once: a request can fail after the page closed, when `ref` is gone.
  late final AppErrorReporter _errorReporter;

  @override
  void initState() {
    super.initState();
    _errorReporter = ref.read(appErrorReporterProvider);
    ref.listenManual<bool>(readingPlanCheckinRejectionNoticeProvider, (
      _,
      hasNotice,
    ) {
      if (hasNotice) {
        WidgetsBinding.instance
          ..addPostFrameCallback((_) => _showCheckinRejectedNotice())
          ..ensureVisualUpdate();
      }
    }, fireImmediately: true);
    unawaited(ref.read(readingPlanCheckinSenderProvider).sendQueued());
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    // Kept through a refresh that fails, never another account's.
    final account = ref.watch(localAccountKeyProvider);
    final assignmentsAsync = _view == _ReadingPlanView.current
        ? ref
              .watch(activeReadingPlanAssignmentsProvider)
              .memberStateFor(account)
        : ref
              .watch(readingPlanHistoryProvider)
              .memberStateFor(account)
              .whenData((page) {
                _syncHistoryBasePage(page);
                return [...page.items, ..._additionalHistory];
              });

    return Scaffold(
      appBar: SecondaryAppBar(
        title: l10n.mineReadingPlansTitle,
        onBack: () => _goBack(context),
        actions: [
          IconButton(
            tooltip: l10n.readingPlanBrowseAction,
            onPressed: () => showReadingPlanCatalog(context),
            icon: const Icon(Icons.playlist_add_rounded),
          ),
          const SizedBox(width: 8),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 14),
            child: Md3ExpressiveBentoTabBar<_ReadingPlanView>(
              selectedValue: _view,
              onChanged: (nextView) {
                if (nextView == _view) return;
                setState(() {
                  _invalidateHistoryRequest();
                  _view = nextView;
                });
              },
              items: [
                Md3ExpressiveBentoTabItem(
                  value: _ReadingPlanView.current,
                  label: l10n.readingPlanCurrentTab,
                ),
                Md3ExpressiveBentoTabItem(
                  value: _ReadingPlanView.history,
                  label: l10n.readingPlanHistoryTab,
                ),
              ],
            ),
          ),
          Expanded(
            child: assignmentsAsync.when(
              loading: () => const AppLoadingState(),
              error: (error, stackTrace) => ReadingPlanCollectionErrorState(
                onRetry: _invalidateCurrentView,
              ),
              data: (assignments) => AppRefreshIndicator(
                showsContent: true,
                onRefresh: _refreshCurrentView,
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(20, 0, 20, 28),
                  children: [
                    if (_view == _ReadingPlanView.current) ...[
                      const ReadingPlanReminderCard(),
                      const SizedBox(height: 12),
                    ],
                    if (assignments.isEmpty)
                      ReadingPlanCollectionEmptyState(
                        message: _view == _ReadingPlanView.current
                            ? l10n.readingPlanCurrentEmpty
                            : l10n.readingPlanHistoryEmpty,
                        actionLabel: _view == _ReadingPlanView.current
                            ? l10n.readingPlanBrowseAction
                            : null,
                        onAction: _view == _ReadingPlanView.current
                            ? () => showReadingPlanCatalog(context)
                            : null,
                      )
                    else
                      for (final assignment in assignments) ...[
                        ReadingPlanAssignmentCard(
                          assignment: assignment,
                          busy: _busyAssignmentIds.contains(assignment.id),
                          onTap: () => assignment.isHistory
                              ? _openHistory(assignment)
                              : _openActivePlan(assignment),
                          onPause: assignment.canPause
                              ? () => _updateStatus(
                                  assignment,
                                  ReadingPlanAssignmentStatus.paused,
                                )
                              : null,
                          onResume: assignment.canResume
                              ? () => _updateStatus(
                                  assignment,
                                  ReadingPlanAssignmentStatus.active,
                                )
                              : null,
                          onAbandon: assignment.isHistory
                              ? null
                              : () => _confirmAbandon(assignment),
                        ),
                        const SizedBox(height: 8),
                      ],
                    if (_view == _ReadingPlanView.history &&
                        _historyNextCursor != null) ...[
                      const SizedBox(height: 4),
                      if (_isLoadingMoreHistory)
                        const AppLoadingState()
                      else
                        AppButton(
                          label: _historyLoadMoreFailed
                              ? l10n.retryAction
                              : l10n.readingPlanLoadMoreAction,
                          icon: _historyLoadMoreFailed
                              ? Icons.refresh_rounded
                              : Icons.expand_more_rounded,
                          expanded: true,
                          onPressed: _loadMoreHistory,
                        ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _updateStatus(
    ReadingPlanAssignment assignment,
    ReadingPlanAssignmentStatus status,
  ) async {
    if (_busyAssignmentIds.contains(assignment.id)) return;
    setState(() => _busyAssignmentIds.add(assignment.id));
    try {
      await ref
          .read(readingPlanActionsProvider)
          .updateStatus(assignment.id, status);
    } catch (error, stack) {
      _showActionError(error, stack);
    } finally {
      if (mounted) {
        setState(() => _busyAssignmentIds.remove(assignment.id));
      }
    }
  }

  Future<void> _openActivePlan(ReadingPlanAssignment assignment) async {
    final plan = ReadingPlan(
      id: assignment.planId,
      title: assignment.planTitle,
      description: '',
      status: ReadingPlanStatus.published,
      visibility: ReadingPlanVisibility.public,
      locale: Localizations.localeOf(context).languageCode,
      durationDays: assignment.planDurationDays,
      createdAt: assignment.createdAt,
      updatedAt: assignment.updatedAt,
    );
    await showAppBottomSheet<void>(
      context: context,
      showDragHandle: false,
      heightFactor: 0.85,
      builder: (sheetContext) => ReadingPlanDetailSheet(
        plan: plan,
        onOpenSession: (session) {
          Navigator.of(sheetContext).pop();
          if (!mounted) return;
          openReadingPlanDayInReader(context, session);
        },
      ),
    );
  }

  Future<void> _openHistory(ReadingPlanAssignment assignment) async {
    await showAppBottomSheet<void>(
      context: context,
      showDragHandle: false,
      heightFactor: 0.85,
      builder: (sheetContext) => ReadingPlanHistorySheet(
        assignmentId: assignment.id,
        onRestart: (history) {
          Navigator.of(sheetContext).pop();
          _restart(history);
        },
      ),
    );
  }

  Future<void> _restart(ReadingPlanAssignment assignment) async {
    final activeAssignments = ref
        .read(activeReadingPlanAssignmentsProvider)
        .memberValueFor(ref.read(localAccountKeyProvider));
    if (activeAssignments?.any((item) => item.planId == assignment.planId) ??
        false) {
      setState(() => _view = _ReadingPlanView.current);
      return;
    }
    if (_busyAssignmentIds.contains(assignment.id)) return;
    setState(() => _busyAssignmentIds.add(assignment.id));
    try {
      await ref.read(readingPlanActionsProvider).start(assignment.planId);
      if (!mounted) return;
      setState(() => _view = _ReadingPlanView.current);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            AppLocalizations.of(context)!.readingPlanRestartedMessage,
          ),
        ),
      );
    } catch (error, stack) {
      _showActionError(error, stack);
    } finally {
      if (mounted) {
        setState(() => _busyAssignmentIds.remove(assignment.id));
      }
    }
  }

  Future<void> _confirmAbandon(ReadingPlanAssignment assignment) async {
    final confirmed = await showReadingPlanAbandonDialog(context);
    if (confirmed ?? false) {
      await _updateStatus(assignment, ReadingPlanAssignmentStatus.abandoned);
    }
  }

  Future<void> _refreshCurrentView() async {
    await ref.read(readingPlanCheckinSenderProvider).sendQueued();
    // The member may have left the page while check-ins were sent.
    if (!mounted) {
      return;
    }
    if (_view == _ReadingPlanView.current) {
      final assignments = activeReadingPlanAssignmentsProvider.future;
      await ref.refresh(assignments).then<void>((_) {});
      return;
    }
    setState(_resetHistoryPagination);
    await ref.refresh(readingPlanHistoryProvider.future).then<void>((_) {});
  }

  void _invalidateCurrentView() => retryAfterSessionError(
    ref,
    _view == _ReadingPlanView.current
        ? activeReadingPlanAssignmentsProvider
        : readingPlanHistoryProvider,
  );

  /// Reports a failure that is not the backend's answer or the network.
  void _reportUnexpected(Object error, StackTrace stack, String context) =>
      _errorReporter.reportUnlessExpected(error, stack, context: context);

  void _showActionError(Object error, StackTrace stack) {
    _reportUnexpected(error, stack, 'changing a reading plan');
    if (!mounted) return;
    final l10n = AppLocalizations.of(context)!;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(readingPlanActionErrorMessage(l10n, error))),
    );
  }

  void _showCheckinRejectedNotice() {
    if (!mounted ||
        !ref
            .read(readingPlanCheckinRejectionsProvider.notifier)
            .takeCurrent()) {
      return;
    }
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          AppLocalizations.of(context)!.readingPlanCheckinRejectedMessage,
        ),
      ),
    );
  }

  void _syncHistoryBasePage(ReadingPlanAssignmentPage page) {
    final key = [
      for (final item in page.items) '${item.id}:${item.updatedAt}',
      page.nextCursor ?? '',
    ].join('|');
    if (_historyBaseKey == key) return;
    _invalidateHistoryRequest();
    _historyBaseKey = key;
    _historyNextCursor = page.nextCursor;
    _additionalHistory = const [];
    _historyLoadMoreFailed = false;
  }

  Future<void> _loadMoreHistory() async {
    final cursor = _historyNextCursor;
    if (cursor == null || _isLoadingMoreHistory) return;
    final requestSerial = ++_historyRequestSerial;
    final baseKey = _historyBaseKey;
    setState(() {
      _isLoadingMoreHistory = true;
      _historyLoadMoreFailed = false;
    });
    try {
      final page = await ref
          .read(readingPlanActionsProvider)
          .loadHistoryPage(cursor: cursor, limit: _historyPageSize);
      if (!_isCurrentHistoryRequest(requestSerial, baseKey)) return;
      final existingIds = {
        ...?ref
            .read(readingPlanHistoryProvider)
            .memberValueFor(ref.read(localAccountKeyProvider))
            ?.items
            .map((item) => item.id),
        ..._additionalHistory.map((item) => item.id),
      };
      setState(() {
        _additionalHistory = [
          ..._additionalHistory,
          ...page.items.where((item) => existingIds.add(item.id)),
        ];
        _historyNextCursor = page.nextCursor;
      });
    } catch (error, stack) {
      _reportUnexpected(error, stack, 'loading reading plan history');
      if (_isCurrentHistoryRequest(requestSerial, baseKey)) {
        setState(() => _historyLoadMoreFailed = true);
      }
    } finally {
      if (_isCurrentHistoryRequest(requestSerial, baseKey)) {
        setState(() => _isLoadingMoreHistory = false);
      }
    }
  }

  void _resetHistoryPagination() {
    _invalidateHistoryRequest();
    _historyBaseKey = null;
    _historyNextCursor = null;
    _additionalHistory = const [];
    _historyLoadMoreFailed = false;
    _isLoadingMoreHistory = false;
  }

  void _invalidateHistoryRequest() {
    _historyRequestSerial += 1;
    _isLoadingMoreHistory = false;
  }

  bool _isCurrentHistoryRequest(int requestSerial, String? baseKey) {
    return mounted &&
        _view == _ReadingPlanView.history &&
        requestSerial == _historyRequestSerial &&
        baseKey == _historyBaseKey;
  }

  void _goBack(BuildContext context) {
    if (context.canPop()) {
      context.pop();
    } else {
      context.goNamed(AppRouteNames.mine);
    }
  }
}

enum _ReadingPlanView { current, history }
