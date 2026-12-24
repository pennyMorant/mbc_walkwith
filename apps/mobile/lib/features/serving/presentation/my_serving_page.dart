import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/app_routes.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../../l10n/app_localizations.dart';
import '../../../shared/widgets/app_button.dart';
import '../../../shared/widgets/app_loading_state.dart';
import '../../../shared/widgets/app_refresh_indicator.dart';
import '../../../shared/widgets/content_load_error_view.dart';
import '../../../shared/widgets/member_sign_in_card.dart';
import '../../../shared/widgets/md3_expressive.dart';
import '../../../shared/widgets/secondary_app_bar.dart';
import '../../../shared/widgets/session_restore_error_view.dart';
import '../application/serving_providers.dart';
import '../domain/serving_assignment.dart';
import '../domain/serving_availability.dart';
import 'widgets/serving_assignment_section.dart';
import 'widgets/serving_availability_card.dart';
import 'widgets/serving_availability_sheet.dart';

class MyServingPage extends ConsumerWidget {
  const MyServingPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    // Only chooses guest or member views; serving actions resolve the member.
    final memberAsync = ref.watch(currentMemberProvider);
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: SecondaryAppBar(
          title: l10n.servingTitle,
          onBack: () => _goBack(context),
        ),
        body: memberAsync.when(
          loading: () => const AppLoadingState(),
          error: (error, stackTrace) => const SessionRestoreErrorView(),
          data: (member) => member == null
              ? MemberSignInCard(
                  onSignIn: () => context.goNamed(AppRouteNames.mine),
                )
              : Column(
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
                      child: Md3ExpressiveBentoTabControllerBar(
                        items: [
                          Md3ExpressiveBentoTabItem(
                            value: 0,
                            label: l10n.servingScheduleTab,
                          ),
                          Md3ExpressiveBentoTabItem(
                            value: 1,
                            label: l10n.servingAvailabilityTab,
                          ),
                        ],
                      ),
                    ),
                    Expanded(
                      child: TabBarView(
                        children: [
                          _ServingScheduleView(
                            assignmentsAsync: ref
                                .watch(servingAssignmentsProvider)
                                .memberStateFor(
                                  ref.watch(localAccountKeyProvider),
                                ),
                          ),
                          _ServingAvailabilityView(
                            availabilityAsync: ref
                                .watch(servingAvailabilityProvider)
                                .memberStateFor(
                                  ref.watch(localAccountKeyProvider),
                                ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
        ),
      ),
    );
  }

  void _goBack(BuildContext context) {
    if (context.canPop()) {
      context.pop();
      return;
    }
    context.goNamed(AppRouteNames.mine);
  }
}

class _ServingScheduleView extends ConsumerWidget {
  const _ServingScheduleView({required this.assignmentsAsync});

  final AsyncValue<List<ServingAssignment>> assignmentsAsync;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return AppRefreshIndicator(
      onRefresh: () => ref.refresh(servingAssignmentsProvider.future),
      showsContent: assignmentsAsync.hasValue,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          ServingAssignmentSection(
            assignmentsAsync: assignmentsAsync,
            onOpen: (assignment) => context.pushNamed(
              AppRouteNames.servingDetail,
              pathParameters: {'assignmentId': assignment.id},
            ),
          ),
        ],
      ),
    );
  }
}

class _ServingAvailabilityView extends ConsumerWidget {
  const _ServingAvailabilityView({required this.availabilityAsync});

  final AsyncValue<List<ServingAvailability>> availabilityAsync;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l10n = AppLocalizations.of(context)!;
    return availabilityAsync.when(
      loading: () => const AppLoadingState(),
      error: (error, stackTrace) => ContentLoadErrorView(
        onRetry: () => ref.invalidate(servingAvailabilityProvider),
      ),
      data: (records) => AppRefreshIndicator(
        showsContent: true,
        onRefresh: () => ref.refresh(servingAvailabilityProvider.future),
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 28),
          children: [
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: AppButton(
                label: l10n.servingAvailabilityAddAction,
                icon: Icons.add,
                variant: AppButtonVariant.filled,
                onPressed: () => _addAvailability(context),
              ),
            ),
            const SizedBox(height: 12),
            if (records.isEmpty)
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(18),
                  child: Text(l10n.servingAvailabilityEmptyBody),
                ),
              )
            else
              for (final record in records) ...[
                ServingAvailabilityCard(record: record),
                const SizedBox(height: 8),
              ],
          ],
        ),
      ),
    );
  }

  Future<void> _addAvailability(BuildContext context) async {
    final created = await ServingAvailabilitySheet.show(context);
    if (created && context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            AppLocalizations.of(context)!.servingAvailabilityCreateSuccess,
          ),
        ),
      );
    }
  }
}
