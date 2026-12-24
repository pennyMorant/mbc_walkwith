import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../../core/identity/member_session_models.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/utils/app_formatters.dart';
import '../../../shared/utils/action_error_message.dart';
import '../../../shared/utils/session_retry.dart';
import '../../../shared/widgets/app_loading_state.dart';
import '../../../shared/widgets/app_refresh_indicator.dart';
import '../../../shared/widgets/content_load_error_view.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../application/group_actions.dart';
import '../application/group_providers.dart';
import '../domain/group_material_assignment.dart';
import '../domain/ministry_group.dart';
import 'widgets/ministry_group_card.dart';

class GroupDetailPage extends ConsumerStatefulWidget {
  const GroupDetailPage({super.key, required this.groupId});

  final String groupId;

  @override
  ConsumerState<GroupDetailPage> createState() => _GroupDetailPageState();
}

class _GroupDetailPageState extends ConsumerState<GroupDetailPage> {
  bool _isSubmitting = false;

  @override
  Widget build(BuildContext context) {
    // Kept through a refresh that fails, never another account's.
    final account = ref.watch(localAccountKeyProvider);
    final groupAsync = ref
        .watch(ministryGroupByIdProvider(widget.groupId))
        .memberStateFor(account);
    // Only chooses the apply control; group actions resolve the member.
    final member = ref.watch(currentMemberProvider);
    return Scaffold(
      appBar: SecondaryAppBar(title: '', onBack: () => _goBack(context)),
      body: groupAsync.when(
        loading: () => const AppLoadingState(),
        error: (error, stackTrace) => ContentLoadErrorView(
          onRetry: () => retryAfterSessionError(
            ref,
            ministryGroupByIdProvider(widget.groupId),
          ),
        ),
        data: (group) {
          final materialsAsync = group.isMember
              ? ref
                    .watch(groupMaterialAssignmentsProvider(widget.groupId))
                    .memberStateFor(account)
              : const AsyncData<List<GroupMaterialAssignment>>([]);
          return AppRefreshIndicator(
            showsContent: true,
            onRefresh: () async {
              final groupRefresh = ref.refresh(
                ministryGroupByIdProvider(widget.groupId).future,
              );
              if (group.isMember) {
                await Future.wait([
                  groupRefresh,
                  ref.refresh(
                    groupMaterialAssignmentsProvider(widget.groupId).future,
                  ),
                ]);
              } else {
                await groupRefresh;
              }
            },
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 28),
              children: [
                MinistryGroupCard(
                  group: group,
                  isSubmitting: _isSubmitting,
                  descriptionMaxLines: null,
                  onApply: group.canApply ? _applyControl(member, group) : null,
                  onWithdraw: group.hasSubmittedApplication
                      ? () => _withdraw(group)
                      : null,
                ),
                if (group.isMember) ...[
                  const SizedBox(height: 16),
                  _GroupMaterialsSection(materialsAsync: materialsAsync),
                ],
              ],
            ),
          );
        },
      ),
    );
  }

  /// A guest's apply opens sign-in; it stays disabled while the session
  /// restores, so a member is never sent to sign-in during startup.
  VoidCallback? _applyControl(
    AsyncValue<MemberSession?> member,
    MinistryGroup group,
  ) {
    if (!member.hasValue) {
      return null;
    }
    if (member.value == null) {
      return () => context.pushNamed(AppRouteNames.memberLoginEmail);
    }
    return () => _apply(group);
  }

  Future<void> _apply(MinistryGroup group) {
    return _submit(
      group,
      () => ref.read(groupActionsProvider).apply(group),
      AppLocalizations.of(context)!.groupApplicationSubmitSuccess,
      reportContext: 'applying to a group',
    );
  }

  Future<void> _withdraw(MinistryGroup group) {
    return _submit(
      group,
      () => ref.read(groupActionsProvider).withdraw(group),
      AppLocalizations.of(context)!.groupApplicationWithdrawSuccess,
      reportContext: 'withdrawing a group application',
    );
  }

  Future<void> _submit(
    MinistryGroup group,
    Future<void> Function() action,
    String successMessage, {
    required String reportContext,
  }) async {
    if (_isSubmitting) {
      return;
    }
    setState(() => _isSubmitting = true);
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await action();
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(successMessage)));
      }
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(error, stack, context: reportContext);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              actionErrorMessage(
                error,
                fallback: AppLocalizations.of(context)!.actionFailedError,
                signInRequired: AppLocalizations.of(context)!
                    .groupSignInRequired,
              ),
            ),
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _isSubmitting = false);
      }
    }
  }

  void _goBack(BuildContext context) {
    if (context.canPop()) {
      context.pop();
      return;
    }
    context.goNamed(AppRouteNames.life);
  }
}

class _GroupMaterialsSection extends StatelessWidget {
  const _GroupMaterialsSection({required this.materialsAsync});

  final AsyncValue<List<GroupMaterialAssignment>> materialsAsync;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              l10n.groupMaterialsTitle,
              style: Theme.of(context).textTheme.titleMedium
                  ?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 10),
            materialsAsync.when(
              loading: () => const LinearProgressIndicator(),
              error: (error, stackTrace) => Text(l10n.sectionLoadError),
              data: (materials) => materials.isEmpty
                  ? Text(l10n.groupMaterialsEmpty)
                  : Column(
                      children: [
                        for (final material in materials)
                          ListTile(
                            contentPadding: EdgeInsets.zero,
                            leading: const Icon(Icons.menu_book_outlined),
                            title: Text(material.title),
                            subtitle: material.dueAt == null
                                ? null
                                : Text(
                                    formatDateOnly(context, material.dueAt!),
                                  ),
                          ),
                      ],
                    ),
            ),
          ],
        ),
      ),
    );
  }
}
