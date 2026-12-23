import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/widgets/app_button.dart';
import '../../../shared/widgets/app_loading_state.dart';
import '../../../shared/widgets/md3_expressive.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../../../theme/app_colors.dart';
import '../../study/data/reading_plan_checkin_queue.dart';
import '../../study/data/reading_plan_reminder_service.dart';
import '../../study/data/reading_plan_repository.dart';
import '../../study/domain/reading_plan.dart';
import '../../study/presentation/widgets/reading_plan_detail_sheet.dart';
import 'reading_plan_navigation.dart';
import 'widgets/reading_plan_assignment_card.dart';
import 'widgets/reading_plan_collection_states.dart';
import 'widgets/reading_plan_history_sheet.dart';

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

  @override
  void initState() {
    super.initState();
    unawaited(_flushPendingCheckins());
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final assignmentsAsync = _view == _ReadingPlanView.current
        ? ref.watch(activeReadingPlanAssignmentsProvider)
        : ref.watch(readingPlanHistoryProvider).whenData((page) {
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
              data: (assignments) => RefreshIndicator(
                onRefresh: _refreshCurrentView,
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(20, 0, 20, 28),
                  children: [
                    if (_view == _ReadingPlanView.current) ...[
                      const _ReadingPlanReminderCard(),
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
                          onPause: assignment.status == 'active'
                              ? () => _updateStatus(assignment, 'paused')
                              : null,
                          onResume: assignment.status == 'paused'
                              ? () => _updateStatus(assignment, 'active')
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
    String status,
  ) async {
    if (_busyAssignmentIds.contains(assignment.id)) return;
    setState(() => _busyAssignmentIds.add(assignment.id));
    try {
      final identity = await readReadingPlanIdentityForAction(ref);
      await ref
          .read(readingPlanRepositoryProvider)
          .updateAssignmentStatus(
            assignmentId: assignment.id,
            status: status,
            identity: identity,
          );
      invalidateReadingPlanAssignmentProviders(ref);
    } catch (_) {
      _showActionError();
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
      status: 'published',
      visibility: 'public',
      locale: Localizations.localeOf(context).languageCode,
      durationDays: assignment.planDurationDays,
      createdAt: assignment.createdAt,
      updatedAt: assignment.updatedAt,
    );
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: false,
      builder: (sheetContext) => ReadingPlanDetailSheet(
        plan: plan,
        onOpenSession: (session) {
          Navigator.of(sheetContext).pop();
          if (!mounted) return;
          openReadingPlanSessionInReader(context, session);
        },
        onOpenReference: (reference) {
          Navigator.of(sheetContext).pop();
          if (!mounted) return;
          context.pushNamed(
            AppRouteNames.studyReader,
            pathParameters: {
              'bookId': reference.bookId,
              'chapter': '${reference.chapter}',
            },
            queryParameters: {
              'verse': '${reference.startVerse}',
              'source': 'plan',
              if (plan.title.isNotEmpty) 'planTitle': plan.title,
            },
          );
        },
      ),
    );
  }

  Future<void> _openHistory(ReadingPlanAssignment assignment) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: false,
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
        .value;
    if (activeAssignments?.any((item) => item.planId == assignment.planId) ??
        false) {
      setState(() => _view = _ReadingPlanView.current);
      return;
    }
    if (_busyAssignmentIds.contains(assignment.id)) return;
    setState(() => _busyAssignmentIds.add(assignment.id));
    try {
      final identity = await readReadingPlanIdentityForAction(ref);
      await ref
          .read(readingPlanRepositoryProvider)
          .selfAssign(assignment.planId, identity);
      invalidateReadingPlanAssignmentProviders(ref);
      if (!mounted) return;
      setState(() => _view = _ReadingPlanView.current);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            AppLocalizations.of(context)!.readingPlanRestartedMessage,
          ),
        ),
      );
    } catch (_) {
      _showActionError();
    } finally {
      if (mounted) {
        setState(() => _busyAssignmentIds.remove(assignment.id));
      }
    }
  }

  Future<void> _confirmAbandon(ReadingPlanAssignment assignment) async {
    final l10n = AppLocalizations.of(context)!;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(l10n.readingPlanAbandonAction),
        content: Text(l10n.readingPlanAbandonConfirmBody),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: Text(MaterialLocalizations.of(context).cancelButtonLabel),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: Text(l10n.readingPlanAbandonAction),
          ),
        ],
      ),
    );
    if (confirmed ?? false) {
      await _updateStatus(assignment, 'abandoned');
    }
  }

  Future<void> _flushPendingCheckins() async {
    try {
      final queue = ref.read(readingPlanCheckinQueueProvider);
      if (queue.pendingEntries().isEmpty) return;
      final identity = await readReadingPlanIdentityForAction(ref);
      final flushed = await queue.flush(
        repository: ref.read(readingPlanRepositoryProvider),
        identity: identity,
      );
      if (flushed > 0 && mounted) {
        invalidateReadingPlanAssignmentProviders(ref);
      }
    } catch (_) {
      // Keep queued entries for next retry.
    }
  }

  Future<void> _refreshCurrentView() async {
    await _flushPendingCheckins();
    if (_view == _ReadingPlanView.current) {
      await ref
          .refresh(activeReadingPlanAssignmentsProvider.future)
          .then<void>((_) {});
      return;
    }
    setState(_resetHistoryPagination);
    await ref.refresh(readingPlanHistoryProvider.future).then<void>((_) {});
  }

  void _invalidateCurrentView() {
    if (_view == _ReadingPlanView.current) {
      ref.invalidate(activeReadingPlanAssignmentsProvider);
    } else {
      ref.invalidate(readingPlanHistoryProvider);
    }
  }

  void _showActionError() {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(AppLocalizations.of(context)!.readingPlanActionError),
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
      final identity = await readReadingPlanIdentityForAction(ref);
      final page = await ref
          .read(readingPlanRepositoryProvider)
          .listMyAssignments(
            identity,
            scope: 'history',
            limit: _historyPageSize,
            cursor: cursor,
          );
      if (!_isCurrentHistoryRequest(requestSerial, baseKey)) return;
      final existingIds = {
        ...?ref
            .read(readingPlanHistoryProvider)
            .value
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
    } catch (_) {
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

class _ReadingPlanReminderCard extends ConsumerWidget {
  const _ReadingPlanReminderCard();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    final theme = Theme.of(context);
    final colorScheme = theme.colorScheme;
    final reminder = ref.watch(readingPlanReminderProvider);
    final controller = ref.read(readingPlanReminderProvider.notifier);

    return Material(
      color: colorScheme.tintedCardColor,
      borderRadius: BorderRadius.circular(Md3ExpressiveTokens.outerRadius),
      clipBehavior: Clip.antiAlias,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 12, 12),
        child: Row(
          children: [
            Md3ExpressiveIconBadge(
              icon: Icons.notifications_active_outlined,
              backgroundColor: colorScheme.tertiaryContainer,
              foregroundColor: colorScheme.onTertiaryContainer,
              shape: Md3ExpressiveBadgeShape.squircle,
              size: 36,
              iconSize: 19,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    l10n.readingPlanReminderTitle,
                    style: theme.textTheme.titleSmall?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 2),
                  InkWell(
                    borderRadius: BorderRadius.circular(6),
                    onTap: () async {
                      final picked = await showTimePicker(
                        context: context,
                        initialTime: reminder.timeOfDay,
                      );
                      if (picked != null) {
                        await controller.setTime(
                          time: picked,
                          notificationTitle: l10n.readingPlanReminderTitle,
                          notificationBody:
                              l10n.readingPlanReminderNotificationBody,
                        );
                      }
                    },
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 2),
                      child: Text(
                        reminder.enabled
                            ? l10n.readingPlanReminderTimeLabel(
                                reminder.formattedTime,
                              )
                            : l10n.readingPlanReminderDisabledBody,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: reminder.enabled
                              ? colorScheme.primary
                              : colorScheme.onSurfaceVariant,
                          fontWeight: reminder.enabled
                              ? FontWeight.w700
                              : FontWeight.w500,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Switch.adaptive(
              value: reminder.enabled,
              onChanged: (enabled) {
                unawaited(
                  controller.setEnabled(
                    enabled: enabled,
                    notificationTitle: l10n.readingPlanReminderTitle,
                    notificationBody: l10n.readingPlanReminderNotificationBody,
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}
