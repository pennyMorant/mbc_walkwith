import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/app_routes.dart';
import '../../../../core/diagnostics/app_error_reporter.dart';
import '../../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../../l10n/app_localizations.dart';
import '../../../../shared/utils/life_action_error_message.dart';
import '../../../../shared/utils/session_retry.dart';
import '../../../../shared/widgets/app_skeleton.dart';
import '../../../../shared/widgets/life_empty_tab_card.dart';
import '../../application/group_actions.dart';
import '../../application/group_providers.dart';
import '../../domain/ministry_group.dart';
import 'ministry_group_card.dart';

class MinistryGroupSection extends ConsumerStatefulWidget {
  const MinistryGroupSection({
    super.key,
    required this.groupsAsync,
    required this.signedIn,
  });

  final AsyncValue<List<MinistryGroup>> groupsAsync;

  /// Whether a member is signed in, which only enables the apply and
  /// withdraw buttons; [GroupActions] resolves the member when it runs.
  final bool signedIn;

  @override
  ConsumerState<MinistryGroupSection> createState() =>
      _MinistryGroupSectionState();
}

class _MinistryGroupSectionState extends ConsumerState<MinistryGroupSection> {
  String? _submittingGroupId;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    if (widget.groupsAsync.isLoading) {
      return const AppSkeletonCardList(
        itemCount: 2,
        padding: EdgeInsets.fromLTRB(20, 0, 20, 16),
      );
    }
    if (widget.groupsAsync.hasError) {
      return LifeEmptyTabCard(
        title: l10n.groupsTitle,
        body: l10n.lifeSectionLoadError,
        action: TextButton.icon(
          onPressed: () => retryAfterSessionError(ref, ministryGroupsProvider),
          icon: const Icon(Icons.refresh),
          label: Text(l10n.retryAction),
        ),
      );
    }

    final groups = widget.groupsAsync.value ?? const <MinistryGroup>[];
    if (groups.isEmpty) {
      return LifeEmptyTabCard(
        title: l10n.groupsTitle,
        body: l10n.groupsEmptyBody,
      );
    }
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
      child: Column(
        children: [
          for (final group in groups) ...[
            MinistryGroupCard(
              group: group,
              isSubmitting: _submittingGroupId == group.id,
              onApply: widget.signedIn ? () => _apply(group) : null,
              onWithdraw: widget.signedIn && group.hasSubmittedApplication
                  ? () => _withdraw(group)
                  : null,
              onOpen: () => context.pushNamed(
                AppRouteNames.groupDetail,
                pathParameters: {'groupId': group.id},
              ),
            ),
            const SizedBox(height: 8),
          ],
        ],
      ),
    );
  }

  Future<void> _apply(MinistryGroup group) async {
    if (_submittingGroupId != null) {
      return;
    }
    setState(() => _submittingGroupId = group.id);
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await ref.read(groupActionsProvider).apply(group);
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            AppLocalizations.of(context)!.groupApplicationSubmitSuccess,
          ),
        ),
      );
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'applying to a group',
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
              signInRequired: AppLocalizations.of(context)!.groupSignInRequired,
            ),
          ),
        ),
      );
    } finally {
      if (mounted) {
        setState(() => _submittingGroupId = null);
      }
    }
  }

  Future<void> _withdraw(MinistryGroup group) async {
    if (_submittingGroupId != null) {
      return;
    }
    setState(() => _submittingGroupId = group.id);
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await ref.read(groupActionsProvider).withdraw(group);
      if (!mounted) {
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            AppLocalizations.of(context)!.groupApplicationWithdrawSuccess,
          ),
        ),
      );
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(
        error,
        stack,
        context: 'withdrawing a group application',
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
              signInRequired: AppLocalizations.of(context)!.groupSignInRequired,
            ),
          ),
        ),
      );
    } finally {
      if (mounted) {
        setState(() => _submittingGroupId = null);
      }
    }
  }
}
